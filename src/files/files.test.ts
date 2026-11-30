// next-app-kit/files, moved from noticebox with its cases: files kept in chunks in the app's database and removed with their owner (or all
// but the fields an app keeps), and a stored file served as a download unless it is a common photo, with a signed link that runs out.
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import BetterSqlite3 from "better-sqlite3";
import { describe, expect, test } from "vitest";
import { readMultipart } from "../multipart/index.js";
import { CHUNK_BYTES, FILES_SCHEMA, FileStore, contentDisposition, diskResponse, fileResponse, fileRoute, signedFileUrl, signedFor } from "./index.js";

const tmp = () => mkdtempSync(join(process.env.DATA_DIR!, "files-"));
const file = (name: string, bytes: number, type = "application/octet-stream") => new File([new Uint8Array(bytes).fill(7)], name, { type });

async function post(fields: Record<string, string>, files: [string, File][] = []): Promise<Request> {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  for (const [k, f] of files) fd.append(k, f);
  const encoded = new Response(fd);
  return new Request("http://test.invalid/f", {
    method: "POST",
    body: await encoded.arrayBuffer(),
    headers: { "content-type": encoded.headers.get("content-type")! },
  });
}

const MB = 1024 * 1024;

function store() {
  const db = new BetterSqlite3(":memory:");
  db.exec(FILES_SCHEMA);
  return { db, files: new FileStore(db) };
}

describe("FileStore", () => {
  test("keeps a file in chunks, from memory or its temporary file, in the owner's order", async () => {
    const { files } = store();
    const u = await readMultipart(await post({}, [["model", file("a.stl", CHUNK_BYTES + 5)]]), {
      files: { model: { maxFiles: 1, maxFileBytes: 2 * MB } },
      tmpDir: tmp(),
    });
    const [a] = files.add("s1", u.files);
    const [b] = files.add("s1", [{ field: "photos", name: "b.png", type: "image/png", data: new Uint8Array([1, 2, 3]) }]);
    await u.cleanup();
    expect(files.of("s1").map((f) => [f.name, f.size])).toEqual([
      ["a.stl", CHUNK_BYTES + 5],
      ["b.png", 3],
    ]);
    expect(files.chunk(a!.id, 0)!.byteLength).toBe(CHUNK_BYTES);
    expect(files.chunk(a!.id, 1)!.byteLength).toBe(5);
    expect(files.chunk(a!.id, 2)).toBeUndefined();
    expect(files.get(b!.id)).toEqual({ id: b!.id, owner: "s1", field: "photos", name: "b.png", type: "image/png", size: 3 });
  });

  test("removes an owner's files with their bytes, or all but the fields kept, and joins the app's transaction", () => {
    const { db, files } = store();
    const data = new Uint8Array([1]);
    files.add("s1", [
      { field: "model", name: "a.stl", type: "x/y", data },
      { field: "photos", name: "b.png", type: "image/png", data },
    ]);
    files.add("s2", [{ field: "model", name: "c.stl", type: "x/y", data }]);
    expect(files.remove(["s1"], { keep: ["model"] })).toBe(1);
    expect(files.of("s1").map((f) => f.name)).toEqual(["a.stl"]);
    expect(() =>
      db.transaction(() => {
        files.remove(["s1", "s2"]);
        throw new Error("no");
      })(),
    ).toThrow("no");
    expect(files.of("s2")).toHaveLength(1);
    expect(files.remove(["s1", "s2"])).toBe(2);
    expect(db.prepare("select count(*) as n from file_chunks").get()).toEqual({ n: 0 });
  });
});

describe("serving", () => {
  const signer = (now = new Date("2026-11-27T10:00:00Z")) => ({ secret: "s".repeat(40), purpose: "test file link", now: () => now });

  test("a stranger's file is a sandboxed download; only a common photo is shown inline, never SVG", async () => {
    const { files } = store();
    const [svg, png] = files.add("s1", [
      { field: "f", name: "x.svg", type: "image/svg+xml", data: new TextEncoder().encode("<svg/>") },
      { field: "f", name: "Bild ä.png", type: "image/png", data: new Uint8Array([1, 2]) },
    ]);
    const s = fileResponse(files, svg!, { inline: true });
    expect(s.headers.get("content-type")).toBe("application/octet-stream");
    expect(s.headers.get("content-disposition")).toMatch(/^attachment;/);
    expect(s.headers.get("x-content-type-options")).toBe("nosniff");
    expect(s.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
    expect(await s.text()).toBe("<svg/>");
    const p = fileResponse(files, png!, { inline: true });
    expect(p.headers.get("content-type")).toBe("image/png");
    expect(p.headers.get("content-disposition")).toBe(`inline; filename="Bild _.png"; filename*=UTF-8''Bild%20%C3%A4.png`);
    expect(new Uint8Array(await p.arrayBuffer())).toEqual(new Uint8Array([1, 2]));
  });

  test("a signed link works for its file until it runs out, and for no other file", () => {
    const { url, expires_at } = signedFileUrl(signer(), "https://app.test/files/abc?inline=1", "abc", 15);
    expect(expires_at).toBe("2026-11-27T10:15:00.000Z");
    const params = new URL(url).searchParams;
    expect(params.get("inline")).toBe("1");
    expect(signedFor(signer(), "abc", params)).toBe(true);
    expect(signedFor(signer(), "abd", params)).toBe(false);
    expect(signedFor({ ...signer(), purpose: "another app" }, "abc", params)).toBe(false);
    expect(signedFor(signer(new Date("2026-11-27T10:15:01Z")), "abc", params)).toBe(false);
  });
  test("the download route: a signed link, or a request the app allows; neither a refused nor a bad link learns whether the file exists", async () => {
    const { files } = store();
    const [png] = files.add("s1", [{ field: "f", name: "a.png", type: "image/png", data: new Uint8Array([1, 2]) }]);
    let signedIn = false;
    const opts = { store: files, signer: signer(), allow: async (req: Request) => signedIn && req.headers.get("cookie") === "s=1" };
    const get = (url: string, id = png!.id, headers: Record<string, string> = {}) => fileRoute(new Request(url, { headers }), id, opts);
    const link = signedFileUrl(signer(), `https://app.test/files/${png!.id}?inline=1`, png!.id, 15).url;

    const shown = await get(link);
    expect(shown.status).toBe(200);
    expect(shown.headers.get("content-type")).toBe("image/png");
    expect((await get(link, "another")).status).toBe(403);
    expect((await get(link.replace(/sig=[^&]+/, "sig=x"))).status).toBe(403);
    expect((await fileRoute(new Request(link), png!.id, { ...opts, signer: signer(new Date("2026-11-27T10:15:01Z")) })).status).toBe(403);

    expect((await get(`https://app.test/files/${png!.id}`)).status).toBe(401);
    expect((await get("https://app.test/files/nope", "nope")).status).toBe(401);
    signedIn = true;
    const dl = await get(`https://app.test/files/${png!.id}`, png!.id, { cookie: "s=1" });
    expect(dl.status).toBe(200);
    expect(dl.headers.get("content-disposition")).toMatch(/^attachment;/);
    expect((await get("https://app.test/files/nope", "nope", { cookie: "s=1" })).status).toBe(404);
  });
});

describe("a file on disk", () => {
  const onDisk = (bytes = "bytes") => {
    const path = join(tmp(), "f");
    writeFileSync(path, bytes);
    return path;
  };

  test("is a download with the safe headers, and null when it is gone", async () => {
    const r = (await diskResponse({ path: onDisk(), type: "image/svg+xml", name: "a.svg" }, { inline: true }))!;
    expect(await r.text()).toBe("bytes");
    expect(Object.fromEntries(r.headers)).toMatchObject({
      "content-type": "application/octet-stream",
      "content-length": "5",
      "content-disposition": "attachment; filename=\"a.svg\"; filename*=UTF-8''a.svg",
      "cache-control": "private, no-store",
      "content-security-policy": "default-src 'none'; sandbox",
      "x-content-type-options": "nosniff",
    });
    expect(await diskResponse({ path: join(tmp(), "none"), type: "image/png" })).toBeNull();
  });

  test("is shown only in a type the app names, with its own type, cache and policy", async () => {
    const o = { inline: true, show: new Set(["application/pdf"]), cache: "private, max-age=60", csp: "default-src 'none'", downloadType: "model/3mf" };
    const pdf = (await diskResponse({ path: onDisk(), type: "application/pdf" }, o))!;
    expect(Object.fromEntries(pdf.headers)).toMatchObject({
      "content-type": "application/pdf",
      "content-disposition": "inline",
      "cache-control": "private, max-age=60",
      "content-security-policy": "default-src 'none'",
    });
    const html = (await diskResponse({ path: onDisk(), type: "text/html" }, o))!;
    expect(html.headers.get("content-type")).toBe("model/3mf");
    expect(html.headers.get("content-disposition")).toBe("attachment");
  });

  test("goes through fileRoute's own checks: the signature first, then the lookup", async () => {
    const signer = { secret: "s", purpose: "p", now: () => new Date() };
    const path = onDisk();
    const asked: string[] = [];
    const route = (url: string, allow = false) =>
      fileRoute(new Request(url), "a", {
        signer,
        allow: () => allow,
        store: (id) => {
          asked.push(id);
          return diskResponse({ path, type: "x/y", name: "a" });
        },
      });
    const url = "http://test.invalid/a";
    expect((await route(url)).status).toBe(401);
    expect((await route(`${url}?exp=1&sig=x`, true)).status).toBe(403);
    expect(asked).toEqual([]);
    expect((await route(signedFileUrl(signer, url, "a", 1).url)).status).toBe(200);
    expect((await route(url, true)).status).toBe(200);
  });
});

test("a name with a lone surrogate, quotes or RFC 8187's reserved characters is a valid header", () => {
  expect(contentDisposition("attachment", "Vase (1)*'ü\ud800\".3mf")).toBe(
    "attachment; filename=\"Vase (1)*'___.3mf\"; filename*=UTF-8''Vase%20%281%29%2A%27%C3%BC%EF%BF%BD%22.3mf",
  );
});
