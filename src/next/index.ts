// next-app-kit/next: the route handlers an app exports from its Next.js route files, thin over the framework-free parts, as noticebox's
// app/api/auth, app/.well-known, app/mcp and app/api/v1 route files were over its backend. Each takes a getter for what it serves, asked
// at the first request rather than when the route module loads (so `next build` opens no database), and asked once: its answer is kept,
// unless it threw, and then it is asked again at the next request. That also keeps /mcp's context one object, which mcpRoute needs (it
// keeps one MCP handler per context object). This is the one part allowed to import Next.js; the handlers need nothing of it beyond
// the standard Request and Response, so an app's tests call them as plain functions.
import type { Uploads } from "../uploads/index.js";
import { once } from "../once.js";
import { mcpRoute, type McpContext } from "../mcp/index.js";
import { ownRestRoute, restRoute, type OpenApiInfo, type Op, type OwnCaller, type OwnRest } from "../rest/index.js";
import { signInSettingsOf, type Auth, type SignInSettings } from "../signin/index.js";
import { apiResourceMetadataRoute, authServerMetadataRoute, openIdConfigRoute, safeNext, type Person } from "../signin/index.js";
import { restCaller } from "../tokens/index.js";

/** What a handler serves, made when it is first needed: an app's own cached runtime, or the parts of it a route uses. */
export type Getter<T> = () => T | Promise<T>;

export type Handler = (req: Request) => Promise<Response>;

/** app/api/auth/[...all]/route.ts: Better Auth (sign-in, sessions, passkeys, the OAuth server's authorize, token, register and jwks). */
export function authHandler(getAuth: Getter<Auth>): { GET: Handler; POST: Handler } {
  const auth = once(getAuth);
  const handle: Handler = async (req) => (await auth()).handler(req);
  return { GET: handle, POST: handle };
}

/**
 * The three /.well-known routes, each the GET of a catch-all route file:
 *   - app/.well-known/oauth-authorization-server/[...issuer]/route.ts: `authorizationServer` (RFC 8414, for the issuer <base>/api/auth);
 *   - app/.well-known/openid-configuration/[...issuer]/route.ts: `openidConfiguration`;
 *   - app/.well-known/oauth-protected-resource/[...path]/route.ts: `protectedResource` (RFC 9728) of /api/v1 and of /mcp, where the 401s of
 *     those two point.
 */
export function wellKnownHandlers(getAuth: Getter<Auth>): { authorizationServer: Handler; protectedResource: Handler; openidConfiguration: Handler } {
  const auth = once(getAuth);
  return {
    authorizationServer: async (req) => authServerMetadataRoute(req, await auth()),
    openidConfiguration: async (req) => openIdConfigRoute(req, await auth()),
    protectedResource: async (req) => {
      const a = await auth();
      // /api/v1's metadata is the kit's; /mcp's (and the bare path's) is @better-auth/mcp's, which Better Auth's handler serves.
      return new URL(req.url).pathname.replace(/\/$/, "") === "/.well-known/oauth-protected-resource/api/v1"
        ? apiResourceMetadataRoute(signInSettingsOf(a))
        : a.handler(req);
    },
  };
}

const notAllowed: Handler = async () => new Response(null, { status: 405, headers: { Allow: "POST" } });

/** app/mcp/route.ts: MCP over Streamable HTTP is POST only; there is no server-sent stream or session to GET or DELETE. The context's `log` gets the tools' failures. */
export function mcpHandler(getCtx: Getter<McpContext>): { POST: Handler; GET: Handler; DELETE: Handler } {
  const ctx = once(getCtx);
  return { POST: async (req) => mcpRoute(req, await ctx()), GET: notAllowed, DELETE: notAllowed };
}

/** What /api/v1 serves: the app's operations and the context they get, the sign-in that says who a caller is, the log, and the OpenAPI info. */
export type RestApp<Ctx> = { auth: Auth; signIn: SignInSettings; ops: Op<Ctx>[]; ctx: Ctx; log: (line: string) => void; openApi?: OpenApiInfo };

type RestHandlers = Record<"GET" | "POST" | "PUT" | "PATCH" | "DELETE", Handler>;

/** app/api/v1/[...path]/route.ts: every operation of the app's table, and /api/v1/openapi.json when `openApi` is given. */
export function restHandler<Ctx>(getApp: Getter<RestApp<Ctx>>): RestHandlers {
  const app = once(getApp);
  return everyMethod(async (req) => {
    const a = await app();
    const caller = await restCaller(req, a.auth, a.signIn);
    return restRoute(req, a.ops, a.ctx, caller, { base: a.signIn.baseUrl, log: a.log, openApi: a.openApi });
  });
}

/** app/<prefix>/[...path]/route.ts, such as app/agent/v1/[...path]/route.ts: a table with callers of the app's own, and its openapi.json likewise. */
export function ownRestHandler<Ctx, Caller extends OwnCaller>(getApi: Getter<OwnRest<Ctx, Caller>>): RestHandlers {
  const api = once(getApi);
  return everyMethod(async (req) => ownRestRoute(req, await api()));
}

const everyMethod = (handle: Handler): RestHandlers => ({ GET: handle, POST: handle, PUT: handle, PATCH: handle, DELETE: handle });

/** app/health/route.ts: what Docker's health check waits for. It says only whether the app answers and its database does. */
export function healthHandler(answers: () => boolean | Promise<boolean>): { GET: () => Promise<Response> } {
  return {
    GET: async () => {
      let up: boolean;
      try {
        up = await answers();
      } catch {
        up = false;
      }
      return Response.json({ status: up ? "ok" : "unavailable" }, { status: up ? 200 : 503, headers: { "cache-control": "no-store" } });
    },
  };
}

const YEAR = 365 * 24 * 60 * 60;

/**
 * A header switch (language, theme): a plain form that posts `field` goes back where it came from (its Referer, a path of this app only),
 * with the choice in a year-long cookie only the server reads. A value that isn't a choice is refused.
 */
export function switchHandler(o: { field: string; cookie: string; allowed: (value: string) => boolean }): { POST: Handler } {
  return {
    POST: async (req) => {
      const value = (await req.formData()).get(o.field);
      if (typeof value !== "string" || !o.allowed(value)) return Response.json({ error: `unknown ${o.field}` }, { status: 400 });
      let back = "/";
      try {
        const url = new URL(req.headers.get("referer") ?? "");
        back = safeNext(url.pathname + url.search);
      } catch {
        // no Referer, or not a URL: back to the start page
      }
      return new Response(null, {
        status: 303,
        headers: {
          location: back,
          "set-cookie": `${o.cookie}=${encodeURIComponent(value)}; Path=/; Max-Age=${YEAR}; SameSite=Lax; HttpOnly`,
          "cache-control": "no-store",
        },
      });
    },
  };
}

/** What pagePerson needs of the app: who a request is from, its sign-in page, and Next's own `headers` and `redirect` (the app's copy of Next). */
export type PagePerson = {
  person: (h: Headers) => Promise<Person | null>;
  signInPage: string;
  headers: () => Promise<Headers>;
  redirect: (url: string) => never;
};

/** Who a page's or a server action's request is from. */
export function pagePerson(o: PagePerson): { requirePerson: (path: string) => Promise<Person>; actionPerson: () => Promise<Person | null> } {
  const actionPerson = async () => o.person(await o.headers());
  return {
    /** For a server action, which a plain POST reaches: each checks it itself. */
    actionPerson,
    /** For a page: the person, or a redirect to the sign-in page that comes back to `path` (as the browser sees it, no language in it). */
    requirePerson: async (path) => (await actionPerson()) ?? o.redirect(`${o.signInPage}?${new URLSearchParams({ next: path })}`),
  };
}

/**
 * app/api/uploads/[token]/route.ts: where create_upload's file is PUT, its token the only credential. Outside the app's proxy, or Next cuts
 * the body at 10 MB.
 */
export function uploadHandler(getUploads: Getter<Uploads>): { PUT: (req: Request, ctx: { params: Promise<{ token: string }> }) => Promise<Response> } {
  const uploads = once(getUploads);
  return { PUT: async (req, ctx) => (await uploads()).receive(req, (await ctx.params).token) };
}
