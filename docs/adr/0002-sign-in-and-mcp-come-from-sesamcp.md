# 2. Sign-in, tokens and MCP come from SesaMCP

Date: 2026-11-29. Status: proposed.

## Decision

`signin`, `tokens`, `mcp` and `testing` are implemented in [SesaMCP](https://github.com/Marceltov/sesamcp), whose TypeScript half started from this package's code. They keep their entry points here as re-exports, so an app changes nothing but the version. `rest`, `multipart`, `files`, `migrations` and `next` stay.

## Consequences

- All MCP code lives in one repository, in two languages, against one conformance suite.
- SesaMCP is AGPL-3.0, so this package is from 0.3.0 on. Releases before that stay Apache-2.0.
- Behaviour change: a token stands on the consent it was issued under. Before, revoking a connection and allowing the same client again within ten minutes revived its old access tokens.
- `whoFor` and `connected` take the token's `iat`.
- `package-lock.json` gets its SesaMCP entry once SesaMCP 0.2.0 is released: the install URL doesn't exist before that, and CI is red until then.
