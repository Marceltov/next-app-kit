"use client";
// The sign-in and the consent page, without the frame: the app puts its own around them (a logo, a ground, a card).
import { useState } from "react";
import type { ConsentView, SignInView } from "next-app-kit/account";
import { authClient } from "./client.js";
import { useAccount } from "./look.js";
import { SignIn } from "./signin.js";

export function SignInPage({ appName, view }: { appName: string; view: SignInView }) {
  const { t, look } = useAccount();
  const { forAssistant, ...form } = view;
  return (
    <>
      <h1 className={look.heading}>{t.signIn}</h1>
      <p className={look.note}>{forAssistant ? t.signInForAssistant(appName) : t.signInIntro(appName)}</p>
      <SignIn {...form} />
    </>
  );
}

/** Allow or deny an MCP client or a script. authClient sends the page's signed query along, which says what is consented to. */
export function ConsentPage({ appName, view }: { appName: string; view: ConsentView }) {
  const { t, look } = useAccount();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const answer = async (accept: boolean) => {
    setBusy(true);
    setFailed(false);
    const { data, error } = await authClient.oauth2.consent({ accept });
    if (!error && data?.url) return window.location.assign(data.url);
    setBusy(false);
    setFailed(true);
  };
  return (
    <>
      <h1 className={look.heading}>{t.consentTitle}</h1>
      <p>{t.consentWants(view.client ?? t.consentUnknown, view.email, appName)}</p>
      <div className={look.fields}>
        <button type="button" className={look.primary} disabled={busy} onClick={() => void answer(true)}>
          {t.allow}
        </button>
        <button type="button" className={look.button} disabled={busy} onClick={() => void answer(false)}>
          {t.deny}
        </button>
      </div>
      {failed ? (
        <p role="alert" className={look.error}>
          {t.consentFailed}
        </p>
      ) : null}
    </>
  );
}
