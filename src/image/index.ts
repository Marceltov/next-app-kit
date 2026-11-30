// next-app-kit/image: what an app's next.config.ts says so that its standalone image works with the kit.

/**
 * Plain Node requires, never bundled: the kit knows an Auth it opened by a module-level WeakMap, so every route must share one copy of it
 * and of Sesamcp.
 */
export const SERVER_EXTERNAL: string[] = ["better-sqlite3", "next-app-kit", "sesamcp"];

/**
 * The files no route imports, for outputFileTracingIncludes: the operator's command (`next-app-kit token`), which is Sesamcp's and reads its
 * service's config with yaml, and the entrypoint.
 */
export const IMAGE_FILES: string[] = ["next-app-kit/dist", "sesamcp/dist", "yaml"].map((p) => `./node_modules/${p}/**`);
