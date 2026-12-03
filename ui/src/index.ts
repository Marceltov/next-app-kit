"use client";
// The cards of a person's own page, the sign-in form the browser client they use, the page's display settings, dialogs and tabs: React,
// without Next.js and without a style of their own.
export { Assistants, Passkeys, Profile, Sessions, Tokens } from "./cards.js";
export { authClient, passkeyClosed } from "./client.js";
export { DisplaySettings, setTheme, useDates, useDisplaySettings, type DisplayValue } from "./display.js";
export { ConfirmDialog, Dialog, type ConfirmDialogProps, type DialogLook, type DialogProps } from "./dialog.js";
export { AccountLook, Card, type Look, type LookProps } from "./look.js";
export { ConsentPage, SignInPage } from "./pages.js";
export { SignIn, type Methods, type Refused } from "./signin.js";
export { Tabs, type TabsLook, type TabsProps } from "./tabs.js";
export { de, en, type AccountTexts } from "./texts.js";
