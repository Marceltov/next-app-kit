import { Uploads } from "../uploads/index.js";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
// next-app-kit/next: the route handlers an app exports from its route files. Each is called here as Next.js calls it, with a Request, against
// Better Auth running for real behind the sign-in test server (../signin/testing.ts), so the tokens are the ones clients hold.
import { afterAll, beforeAll, expect, test } from "vitest";
import * as z from "zod";
import { defineTool, type McpContext } from "../mcp/index.js";
import type { Op } from "../rest/index.js";
import { oauthFor, startHarness, type Harness } from "../harness/index.js";
import { signedInCookie } from "../testing/index.js";
import { createApiToken } from "../tokens/index.js";
import {
  authHandler,
  mcpHandler,
  restHandler,
  ownRestHandler,
  wellKnownHandlers,
  type RestApp,
  healthHandler,
  pagePerson,
  switchHandler,
  uploadHandler,
} from "./index.js";

const greet = defineTool({
  name: "greet",
  description: "Greets someone.",
  input: z.object({ name: z.string() }),
  output: z.object({ greeting: z.string() }),
  handle: async ({ name }) => ({ greeting: `Hello, ${name}`, guidance: ["Say it to them."] }),
});

const OPS: Op<null>[] = [
  {
    method: "GET",
    path: "/greeting",
    operationId: "greet",
    tool: "greet",
    summary: "A greeting",
    tag: "Greetings",
    query: z.object({ name: z.string() }),
    ok: { status: 200, description: "The greeting", schema: z.object({ greeting: z.string() }) },
    errors: [400, 401],
    handle: ({ query, caller }) => ({ status: 200, body: { greeting: `Hello, ${String(query.name)}`, by: caller.actor } }),
  },
];

let h: Harness;
let mcp: McpContext;
let rest: RestApp<null>;

beforeAll(async () => {
  h = await startHarness(["ada@example.com"]);
  mcp = { auth: h.auth, signIn: h.settings, tools: [greet], serverInfo: { name: "t", version: "0.0.1" }, instructions: "A test app.", log: () => {} };
  rest = { auth: h.auth, signIn: h.settings, ops: OPS, ctx: null, log: () => {}, openApi: { title: "Test API", version: "0.0.1" } };
});

afterAll(async () => {
  await h.close();
});

test("authHandler serves Better Auth for GET and POST", async () => {
  const { GET, POST } = authHandler(() => h.auth);
  expect((await GET(new Request(`${h.base}/api/auth/ok`))).status).toBe(200);
  const sent = await POST(
    new Request(`${h.base}/api/auth/email-otp/send-verification-otp`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: h.base },
      body: JSON.stringify({ email: "ada@example.com", type: "sign-in" }),
    }),
  );
  expect(sent.status).toBe(200);
  expect(h.mail.get("ada@example.com")?.code).toMatch(/^\d{6}$/);
});

test("wellKnownHandlers: the authorization server's metadata and its OpenID configuration", async () => {
  const wk = wellKnownHandlers(async () => h.auth);
  const as = (await (await wk.authorizationServer(new Request(`${h.base}/.well-known/oauth-authorization-server/api/auth`))).json()) as Record<string, unknown>;
  expect(as.issuer).toBe(`${h.base}/api/auth`);
  expect(as.registration_endpoint).toBe(`${h.base}/api/auth/oauth2/register`);
  const oidc = (await (await wk.openidConfiguration(new Request(`${h.base}/.well-known/openid-configuration/api/auth`))).json()) as Record<string, unknown>;
  expect(oidc.issuer).toBe(`${h.base}/api/auth`);
});

test("wellKnownHandlers: the protected resources /api/v1 and /mcp, which the 401s on them point to", async () => {
  const wk = wellKnownHandlers(() => h.auth);
  const api = await wk.protectedResource(new Request(`${h.base}/.well-known/oauth-protected-resource/api/v1`));
  expect(api.status).toBe(200);
  expect(await api.json()).toMatchObject({ resource: `${h.base}/api/v1`, authorization_servers: [`${h.base}/api/auth`], resource_name: "Test App API" });
  const res = await wk.protectedResource(new Request(`${h.base}/.well-known/oauth-protected-resource/mcp`));
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ resource: `${h.base}/mcp`, authorization_servers: [`${h.base}/api/auth`] });
});

const rpc = (body: unknown, headers: Record<string, string> = {}) =>
  new Request(`${h.base}/mcp`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2026-07-28",
      "mcp-method": "tools/list",
      ...headers,
    },
    body: JSON.stringify(body),
  });

test("mcpHandler: POST /mcp with a token for /mcp lists the tools; without one, 401 pointing to the metadata; GET and DELETE are 405", async () => {
  let asked = 0;
  const { POST, GET, DELETE } = mcpHandler(() => (asked++, { ...mcp }));
  const list = {
    jsonrpc: "2.0",
    id: 1,
    method: "tools/list",
    params: {
      _meta: {
        "io.modelcontextprotocol/protocolVersion": "2026-07-28",
        "io.modelcontextprotocol/clientInfo": { name: "t", version: "0" },
        "io.modelcontextprotocol/clientCapabilities": {},
      },
    },
  };
  const none = await POST(rpc(list));
  expect(none.status).toBe(401);
  expect(none.headers.get("www-authenticate")).toContain(`${h.base}/.well-known/oauth-protected-resource/mcp`);
  const { tokens } = await oauthFor(h, `${h.base}/mcp`, "ada@example.com");
  const ok = await POST(rpc(list, { authorization: `Bearer ${tokens.access_token}` }));
  expect(ok.status).toBe(200);
  expect(JSON.stringify(await ok.json())).toContain('"greet"');
  // The context is asked for once: mcpRoute keeps one handler per context object, so a new one per request would build one per request.
  expect(asked).toBe(1);
  expect([(await GET(new Request(`${h.base}/mcp`))).status, (await DELETE(new Request(`${h.base}/mcp`, { method: "DELETE" }))).status]).toEqual([405, 405]);
  expect((await GET(new Request(`${h.base}/mcp`))).headers.get("allow")).toBe("POST");
});

test("restHandler: an operation with an API token, 401 without, the OpenAPI document for anyone", async () => {
  const handlers = restHandler(() => rest);
  for (const m of ["GET", "POST", "PUT", "PATCH", "DELETE"] as const) expect(handlers[m]).toBeTypeOf("function");
  const { GET } = handlers;
  const at = `${h.base}/api/v1/greeting?name=Grace`;
  const none = await GET(new Request(at));
  expect(none.status).toBe(401);
  expect(none.headers.get("www-authenticate")).toContain(`${h.base}/.well-known/oauth-protected-resource/api/v1`);
  await signedInCookie(h.auth, "ada@example.com");
  const ada = (await (await h.auth.$context).internalAdapter.findUserByEmail("ada@example.com"))!.user;
  const made = await createApiToken(h.auth, ada.id, { name: "test", scope: "read" });
  if ("error" in made) throw new Error(made.error);
  const ok = await GET(new Request(at, { headers: { authorization: `Bearer ${made.token}` } }));
  expect(ok.status).toBe(200);
  expect(await ok.json()).toEqual({ greeting: "Hello, Grace", by: "ada@example.com" });
  const doc = await GET(new Request(`${h.base}/api/v1/openapi.json`));
  expect(doc.status).toBe(200);
  expect(((await doc.json()) as { info: { title: string } }).info.title).toBe("Test API");
});

test("ownRestHandler: a table under the app's own prefix, for the app's own tokens, with no OAuth metadata", async () => {
  const { GET, POST } = ownRestHandler(() => ({
    prefix: "/agent/v1",
    check: (token: string) => (token === "agt_1" ? { name: "scout", scope: "read" as const } : null),
    base: h.base,
    ops: [{ ...OPS[0]!, handle: ({ ctx, caller }: { ctx: string; caller: { name: string } }) => ({ status: 200, body: { ctx, by: caller.name } }) }],
    ctxOf: (agent: { name: string }) => `for ${agent.name}`,
    log: () => {},
    openApi: { title: "Agent API", version: "1" },
  }));
  const at = `${h.base}/agent/v1/greeting?name=Grace`;
  expect((await GET(new Request(at))).headers.get("www-authenticate")).toBe(`Bearer realm="${h.base}/agent/v1"`);
  const ok = await GET(new Request(at, { headers: { authorization: "Bearer agt_1" } }));
  expect(await ok.json()).toEqual({ ctx: "for scout", by: "scout" });
  expect((await POST(new Request(at, { method: "POST" }))).status).toBe(401);
  const doc = (await (await GET(new Request(`${h.base}/agent/v1/openapi.json`))).json()) as { servers: unknown };
  expect(doc.servers).toEqual([{ url: `${h.base}/agent/v1` }]);
  // The OAuth server issues no token for it, so there is no protected-resource metadata to find.
  const metadata = await wellKnownHandlers(() => h.auth).protectedResource(new Request(`${h.base}/.well-known/oauth-protected-resource/agent/v1`));
  expect(metadata.status).toBe(404);
});

test("a getter that fails is asked again at the next request", async () => {
  let n = 0;
  const { GET } = authHandler(() => {
    if (n++ === 0) throw new Error("not yet");
    return h.auth;
  });
  await expect(GET(new Request(`${h.base}/api/auth/ok`))).rejects.toThrow("not yet");
  expect((await GET(new Request(`${h.base}/api/auth/ok`))).status).toBe(200);
});

test("health says 200 while the database answers, else 503, also when asking throws", async () => {
  expect((await healthHandler(() => true).GET()).status).toBe(200);
  expect((await healthHandler(() => false).GET()).status).toBe(503);
  const r = await healthHandler(() => {
    throw new Error("x");
  }).GET();
  expect([r.status, await r.json()]).toEqual([503, { status: "unavailable" }]);
});

test("a switch keeps the choice in a cookie and goes back within the app only", async () => {
  const { POST } = switchHandler({ field: "lang", cookie: "app_lang", allowed: (v) => v === "de" });
  const post = (lang: string, referer?: string) =>
    POST(new Request("http://app.invalid/api/language", { method: "POST", body: new URLSearchParams({ lang }), headers: referer ? { referer } : {} }));
  const r = await post("de", "http://app.invalid/models/1?tab=a");
  expect([r.status, r.headers.get("location")]).toEqual([303, "/models/1?tab=a"]);
  expect(r.headers.get("set-cookie")).toBe("app_lang=de; Path=/; Max-Age=31536000; SameSite=Lax; HttpOnly");
  expect((await post("de")).headers.get("location")).toBe("/");
  expect((await post("de", "http://evil.invalid//other.invalid/x")).headers.get("location")).toBe("/");
  expect((await post("xx")).status).toBe(400);
});

test("a page without a person goes to the sign-in page and back to its path; an action gets null", async () => {
  const ask = (person: unknown) =>
    pagePerson({
      person: async () => person as never,
      signInPage: "/signin",
      headers: async () => new Headers(),
      redirect: (url) => {
        throw new Error(url);
      },
    });
  await expect(ask(null).requirePerson("/models/1?tab=a")).rejects.toThrow("/signin?next=%2Fmodels%2F1%3Ftab%3Da");
  expect(await ask(null).actionPerson()).toBeNull();
  expect(await ask({ id: "p" }).requirePerson("/")).toEqual({ id: "p" });
});

test("an upload's file is PUT to its token's URL, once, and opened only when asked for", async () => {
  let opened = 0;
  const dir = mkdtempSync(join(process.env.DATA_DIR!, "up-"));
  const uploads = new Uploads({ dir: join(dir, "u"), url: (t) => t, maxBytes: 10 });
  const { PUT } = uploadHandler(() => (opened++, uploads));
  expect(opened).toBe(0);
  const put = (token: string, body: string) => PUT(new Request("http://app.invalid/", { method: "PUT", body }), { params: Promise.resolve({ token }) });
  const made = await uploads.create("me", { filename: "a.3mf" });
  if ("error" in made) throw new Error(made.error);
  expect((await put("nope", "x")).status).toBe(404);
  expect((await put(made.upload_url, "01234567890")).status).toBe(413);
  expect((await put(made.upload_url, "abc")).status).toBe(201);
  expect((await put(made.upload_url, "abc")).status).toBe(409);
  expect(await uploads.take("you", [made.upload_id])).toHaveProperty("error");
  expect(opened).toBe(1);
});
