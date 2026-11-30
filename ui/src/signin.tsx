"use client";
// The sign-in form: a button per provider first, then a passkey, then the mailed code. It keeps the contract the README's "The sign-in
// page" states. During an MCP sign-in every answer names where the authorization goes on (`url`), and that wins over `next`.
import { useState, type FormEvent } from "react";
import { authClient, codeOf, passkeyClosed } from "./client.js";
import { useAccount } from "./look.js";

/** What the kit's `refusedSignIn` answers. */
export type Refused = { provider: string | null; code: string };
export type Methods = { email: boolean; passkey: boolean; providers: { id: string; label: string }[] };

export function SignIn({ methods, next, signInPage, refused }: { methods: Methods; next: string; signInPage: string; refused: Refused | null }) {
  const { t, look } = useAccount();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(refused ? t.refused(refused.provider, refused.code) : null);
  const first = methods.providers[0];

  const attempt = async <R extends { error?: object | null }>(call: () => Promise<R>, words: (e: object) => string | null = () => t.failed) => {
    setBusy(true);
    setError(null);
    const r = await call();
    setBusy(false);
    if (r.error) setError(words(r.error));
    return r.error ? null : r;
  };
  const goOn = (r: { data?: unknown } | null) => {
    if (r) window.location.assign((r.data as { url?: string } | null)?.url ?? next);
  };

  const provider = (id: string) =>
    attempt(() =>
      authClient.signIn.social({ provider: id, callbackURL: next, errorCallbackURL: `${signInPage}?${new URLSearchParams({ provider: id, next })}` }),
    );
  const passkey = async () =>
    goOn(
      await attempt(
        () => authClient.signIn.passkey(),
        (e) => (passkeyClosed(e) ? null : t.failed),
      ),
    );
  const send = async (e: FormEvent) => {
    e.preventDefault();
    const r = await attempt(
      () => authClient.emailOtp.sendVerificationOtp({ email, type: "sign-in" }),
      (e) => (codeOf(e) === "MAIL_NOT_SENT" ? t.mailNotSent : t.failed),
    );
    if (r) setSent(true);
  };
  const verify = async (e: FormEvent) => {
    e.preventDefault();
    goOn(
      await attempt(
        () => authClient.signIn.emailOtp({ email, otp: code.trim() }),
        () => t.wrongCode,
      ),
    );
  };

  return (
    <div className={look.stack}>
      {error ? (
        <p role="alert" className={look.error}>
          {error}
        </p>
      ) : null}
      {methods.providers.map((p) => (
        <button key={p.id} type="button" className={look.primary} disabled={busy} onClick={() => void provider(p.id)}>
          {t.withProvider(p.label)}
        </button>
      ))}
      {methods.passkey ? (
        <button type="button" className={look.button} disabled={busy} onClick={() => void passkey()}>
          {t.withPasskey}
        </button>
      ) : null}
      {first && methods.email ? <p className={look.note}>{t.fallback(first.label)}</p> : null}
      {!methods.email ? null : sent ? (
        <form onSubmit={(e) => void verify(e)} className={look.stack}>
          <p role="status">{t.codeSent(email)}</p>
          <label className={look.label}>
            {t.code}
            <input
              className={look.field}
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          <button type="submit" className={look.primary} disabled={busy}>
            {t.checkCode}
          </button>
          <button
            type="button"
            className={look.link}
            onClick={() => {
              setSent(false);
              setCode("");
            }}
          >
            {t.otherAddress}
          </button>
        </form>
      ) : (
        <form onSubmit={(e) => void send(e)} className={look.stack}>
          <label className={look.label}>
            {t.email}
            <input className={look.field} type="email" name="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <button type="submit" className={first ? look.button : look.primary} disabled={busy}>
            {t.sendCode}
          </button>
        </form>
      )}
      {!first && !methods.email && !methods.passkey ? <p className={look.note}>{t.noMethod}</p> : null}
    </div>
  );
}
