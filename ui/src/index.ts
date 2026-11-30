"use client";
// The cards of a person's own page, the sign-in form and the browser client they use: React, without Next.js and without a style of their
// own.
export { Assistants, Passkeys, Profile, Sessions, Tokens } from "./cards.js";
export { authClient, passkeyClosed } from "./client.js";
export { AccountLook, Card, type Look, type LookProps } from "./look.js";
export { ConsentPage, SignInPage } from "./pages.js";
export { SignIn, type Methods, type Refused } from "./signin.js";
export { de, en, type AccountTexts } from "./texts.js";
