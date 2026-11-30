"use client";
// Better Auth's browser client with the plugins the sign-in, consent and account pages need. It holds no token: the session is an HttpOnly
// cookie. oauthProviderClient carries an MCP client's signed query along, so its authorize step goes on after a sign-in.
import { oauthProviderClient } from "@better-auth/oauth-provider/client";
import { passkeyClient } from "@better-auth/passkey/client";
import { emailOTPClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient({ basePath: "/api/auth", plugins: [emailOTPClient(), passkeyClient(), oauthProviderClient()] });

// How the passkey client says that the person closed the browser's dialog. The browser's own NotAllowedError is passed through by
// @simplewebauthn, and Better Auth says AUTH_CANCELLED for what it can't name.
const CLOSED = ["ERROR_CEREMONY_ABORTED", "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY", "AUTH_CANCELLED"];

/** Whether a passkey call ended because the person closed the browser's dialog, which is no error to show. */
export const passkeyClosed = (error: object): boolean => CLOSED.includes(codeOf(error));

export const codeOf = (error: object): string => (error as { code?: string }).code ?? "";
