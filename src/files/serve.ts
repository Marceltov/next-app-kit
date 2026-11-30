// Serving a stored file, moved from noticebox (backend/files.ts). A stranger chose its name, its bytes and its media type, so it is never
// rendered as a page of the app: everything is a download, except the common photo formats, which an app may show as pictures, and even
// those are sandboxed and never sniffed into something else. SVG is not among them: it can carry script. The bytes are streamed a chunk
// at a time, so a large file never sits in memory whole.
//
// A signed link hands one file to whoever holds it for a few minutes, without signing in: that is how an MCP tool gives a file out
// without its bytes passing through the model. It is signed with the app's secret and names the file and its expiry, nothing else.
import { createHmac, timingSafeEqual } from "node:crypto";
import { openAsBlob } from "node:fs";
import type { FileStore, StoredFile } from "./store.js";

/** The media types an app may show inline as a picture: never SVG. */
export const PICTURE_TYPES: ReadonlySet<string> = new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "image/avif"]);

/** Whether a file may be shown as a picture instead of offered as a download. */
export const isPicture = (f: Pick<StoredFile, "type">): boolean => PICTURE_TYPES.has(f.type);

/** How a file is answered, where the safe default isn't what the app wants. */
export type ServeOptions = {
  /** Show the file in the page rather than download it: only a type in `show`. */
  inline?: boolean;
  /** The types `inline` may show (default: PICTURE_TYPES). An app that adds SVG or PDF keeps `csp`'s `default-src 'none'`. */
  show?: ReadonlySet<string>;
  /** The type a download is sent with (default: application/octet-stream). */
  downloadType?: string;
  /** Cache-Control (default: private, no-store). */
  cache?: string;
  /** Content-Security-Policy (default: loads nothing, sandboxed). Chromium's PDF viewer opens no sandboxed document. */
  csp?: string;
};

/** RFC 6266: an ASCII fallback for old clients, and the real name in UTF-8, encoded as RFC 8187 says (encodeURIComponent leaves ' ( ) * alone). */
export function contentDisposition(kind: "inline" | "attachment", name: string): string {
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  const utf8 = encodeURIComponent(name.toWellFormed()).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${kind}; filename="${ascii}"; filename*=UTF-8''${utf8}`;
}

function served(body: ReadableStream<Uint8Array> | Blob, f: { name?: string; type: string; size: number }, o: ServeOptions): Response {
  const inline = Boolean(o.inline) && (o.show ?? PICTURE_TYPES).has(f.type);
  const kind = inline ? "inline" : "attachment";
  return new Response(body, {
    headers: {
      "content-type": inline ? f.type : (o.downloadType ?? "application/octet-stream"),
      "content-length": String(f.size),
      "content-disposition": f.name === undefined ? kind : contentDisposition(kind, f.name),
      "x-content-type-options": "nosniff",
      "content-security-policy": o.csp ?? "default-src 'none'; sandbox",
      "cache-control": o.cache ?? "private, no-store",
    },
  });
}

/** A file kept in the app's database, as an HTTP answer. Unless `opts` says otherwise it is a download, and only a picture is ever shown. */
export function fileResponse(store: Pick<FileStore, "chunk">, f: StoredFile, opts: ServeOptions = {}): Response {
  let seq = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(c) {
      const chunk = store.chunk(f.id, seq++);
      if (chunk) c.enqueue(chunk);
      else c.close();
    },
  });
  return served(body, f, opts);
}

/** A file kept on disk, by the rules of fileResponse; null when there is none. `path` is the app's own, never a part of a request's. */
export async function diskResponse(f: { path: string; type: string; name?: string }, opts: ServeOptions = {}): Promise<Response | null> {
  let body: Blob;
  try {
    body = await openAsBlob(f.path);
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    // openAsBlob says ERR_INVALID_ARG_VALUE for a file it can't open, whatever the reason.
    if (code === "ENOENT" || code === "ERR_INVALID_ARG_VALUE") return null;
    throw e;
  }
  return served(body, { name: f.name, type: f.type, size: body.size }, opts);
}

/** What a signed link is made and checked with: the app's secret, a word that keeps its links apart from any other app's, and now. */
export type LinkSigner = { secret: string; purpose: string; now: () => Date };

const sign = (s: LinkSigner, id: string, exp: number): string => createHmac("sha256", s.secret).update(`${s.purpose}\n${id}\n${exp}`).digest("base64url");

/** `url` (the file's own URL in the app) with `exp` and `sig` added, working for `minutes` from now. */
export function signedFileUrl(s: LinkSigner, url: string, id: string, minutes: number): { url: string; expires_at: string } {
  const exp = Math.floor(s.now().getTime() / 1000) + minutes * 60;
  const u = new URL(url);
  u.searchParams.set("exp", String(exp));
  u.searchParams.set("sig", sign(s, id, exp));
  return { url: u.toString(), expires_at: new Date(exp * 1000).toISOString() };
}

/** Whether a request's `exp` and `sig` are a link for `id` that has not run out. */
export function signedFor(s: LinkSigner, id: string, params: URLSearchParams): boolean {
  const exp = Number(params.get("exp"));
  const sig = params.get("sig") ?? "";
  if (!Number.isInteger(exp) || exp * 1000 < s.now().getTime()) return false;
  const want = Buffer.from(sign(s, id, exp));
  const got = Buffer.from(sig);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** What the download route needs from the app: its files, its link signer, and who may have a file without a signed link. */
export type FileRouteOptions = {
  /** The app's files in its database, or what answers one of them (diskResponse over the app's own lookup); null when there is none. */
  store: Pick<FileStore, "get" | "chunk"> | ((id: string, opts: { inline: boolean }) => Response | null | Promise<Response | null>);
  signer: LinkSigner;
  /** Whether this request may have the app's files without a signed link: usually, whether someone is signed in. */
  allow: (req: Request) => boolean | Promise<boolean>;
};

/**
 * GET of one file (`id` from the route's path): for whoever holds a signed link to it that has not run out, or for a request `allow`
 * lets through. `?inline=1` asks to show a picture. A link that does not hold is 403, a request without one that `allow` refuses 401,
 * both before the file is looked up, so neither learns whether it exists; then 404 for a file there is not.
 */
export async function fileRoute(req: Request, id: string, opts: FileRouteOptions): Promise<Response> {
  const params = new URL(req.url).searchParams;
  if (params.has("sig")) {
    if (!signedFor(opts.signer, id, params)) return new Response("this link has run out or is not valid; ask for a new one", { status: 403 });
  } else if (!(await opts.allow(req))) return new Response("sign in first", { status: 401 });
  const inline = params.get("inline") === "1";
  const { store } = opts;
  let found: Response | null;
  if (typeof store === "function") found = await store(id, { inline });
  else {
    const f = store.get(id);
    found = f ? fileResponse(store, f, { inline }) : null;
  }
  return found ?? new Response("no such file", { status: 404 });
}
