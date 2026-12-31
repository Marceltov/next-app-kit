# 7. A REST table has the kit's callers or the app's own, never both

Date: 2026-12-31. Status: accepted.

## Context

The REST table was served under `/api/v1` only, for the kit's callers: API tokens and OAuth tokens of a person. An app with a second API, for agents or devices with tokens it makes itself, had to check the token, rewrite the request's path to `/api/v1` and pass `restRoute` a made-up person as the caller (#29). The errors, the 401's `WWW-Authenticate` and the OpenAPI texts then still spoke of the kit's tokens.

## Decision

- `ownRestRoute(req, api)` and `ownRestHandler(getApi)` serve an `OwnRest`: `prefix`, `check(token)`, `ops`, `ctxOf(caller)` and the settings `restRoute` takes. The prefix and the check are both required, and nothing in it takes the kit's `auth` or a `RestCaller`. Both routes share one implementation after the caller is known.
- `check` gets the bearer token alone. A session cookie can't be mistaken for a caller, and handing the request on to `restCaller` by habit isn't possible.
- It fails closed: `null`, or anything that has no `scope`, is 401; a check that throws is 500, because a 401 would tell a client to throw away a token that may be good.
- `/api/v1` is refused as an own prefix: it is the audience of the OAuth server's tokens, and its metadata says so.
- `Op`, `Input`, `openApiDocument` and `checkOpsMirrorTools` take the caller's type as a second parameter, `RestCaller` by default, so a table for one kind of caller doesn't compile for the other.
- `openApiDocument` takes `base` and `prefix` in place of `serverUrl` for such a table.

## Options

1. A table with callers of its own, prefix and check together (chosen).
2. `prefix` and `check` as separate options of `restRoute` and `restHandler`: a forgotten check would open the app's table to the kit's callers.
3. The kit's callers under other prefixes as well: SesaMCP's OAuth server issues tokens for `/api/v1` only, so its tokens and the metadata would name another API than the one called. No app asked for it.

## Consequences

- Good: an app's second API is one object, and its errors, challenge and OpenAPI document are right for its prefix; apps with `/api/v1` alone change nothing.
- Bad: two functions where there was one, each in `rest` and `next`.
- Bad: a people's API can't move off `/api/v1`.
- Bad: the kit can't tell whether a `check` is careful. One that accepts any token opens its table.
- Bad: a caller only has the scopes `read` and `read+write`; anything finer is the operations' own check.
