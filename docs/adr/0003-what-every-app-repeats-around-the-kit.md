# 3. What every app repeats around the kit moves into it

Date: 2026-11-30. Status: proposed.

## Context

preview and portfolio still carried near-identical copies of the database connection, the outcome type and its transaction, the container's entrypoint and the openapi.json generator, and the same health check, switches and sign-in redirect. File responses were written by hand because the kit served only files kept in SQLite (#14), and each image had to list the files its command needs (#13).

## Decision

These become `database`, `outcome`, `mail`, `openapi`, `entrypoint` and `image`, plus `healthHandler`, `switchHandler` and `pagePerson` in `next`, `diskResponse` in `files` and `once`. `fileResponse` keeps its safe defaults; an app names each exception (types shown, media type, cache, policy).

`pagePerson` takes `headers` and `redirect` from the app, so the kit never loads a second copy of Next. `openapi` finds vite and prettier in the app; they are not peers, because a running app has neither.

## Not moved

UI components (ADR 1: the kit ships no UI; since moved, ADR 0004), the proxy's language rewrite (each app's differs) and settings.
