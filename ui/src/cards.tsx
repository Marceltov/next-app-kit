"use client";
// The cards of a person's own page. Each stands alone: the app lays them out, beside its own.
import { useState, useSyncExternalStore, type FormEvent } from "react";
import type { AccountActions, AccountData, AccountProblem } from "next-app-kit/account";
import { timeZones } from "next-app-kit/display";
import { authClient, codeOf, passkeyClosed } from "./client.js";
import { ConfirmDialog } from "./dialog.js";
import { Card, Row, useAccount } from "./look.js";
import type { AccountTexts } from "./texts.js";

const problemText = (t: AccountTexts, p: AccountProblem | null) =>
  p === null ? null : p === "signed_out" ? t.signedOut : p === "name_missing" ? t.tokenNameMissing : t.failed;

/**
 * The person's name, which they may change, the address they sign in with, which stays (the allowlist names it), and the time zone of
 * their dates, when the app passes `saveTimeZone`: their device's, or one they choose for every device.
 */
export function Profile({
  account,
  actions,
}: {
  account: Pick<AccountData, "name" | "email"> & Partial<Pick<AccountData, "timeZone">>;
  actions: Pick<AccountActions, "refresh" | "saveTimeZone">;
}) {
  const { t, look } = useAccount();
  const [name, setName] = useState(account.name);
  const [state, setState] = useState<"saved" | "failed" | null>(null);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const r = await authClient.updateUser({ name: name.trim() });
    setState(r.error ? "failed" : "saved");
    if (!r.error) await actions.refresh();
  };
  return (
    <Card id="account-profile" title={t.profileTitle} intro={t.profileIntro(account.email)} error={state === "failed" ? t.failed : null}>
      <form onSubmit={(e) => void save(e)} className={look.fields}>
        <label className={look.label}>
          {t.name}
          <input
            className={look.field}
            autoComplete="name"
            maxLength={100}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setState(null);
            }}
          />
        </label>
        <button type="submit" className={look.button}>
          {t.nameSave}
        </button>
        {state === "saved" ? (
          <span role="status" className={look.note}>
            {t.saved}
          </span>
        ) : null}
      </form>
      {actions.saveTimeZone ? <TimeZone chosen={account.timeZone ?? null} save={actions.saveTimeZone} refresh={actions.refresh} /> : null}
    </Card>
  );
}

// The zones and the device's own are the browser's to say: the server renders the choice alone, so its list can't differ from the
// browser's and break hydration. The list fills in once the page is live.
const never = () => () => {};
let zones: { all: string[]; device: string | null } | null = null;
const browserZones = () => {
  if (!zones) {
    let device: string | null = null;
    try {
      device = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      // A browser without a zone: the device's stays unnamed.
    }
    zones = { all: timeZones(), device };
  }
  return zones;
};

function TimeZone({ chosen, save, refresh }: { chosen: string | null; save: NonNullable<AccountActions["saveTimeZone"]>; refresh: () => Promise<void> }) {
  const { t, look } = useAccount();
  const live = useSyncExternalStore(never, browserZones, () => null);
  const [zone, setZone] = useState(chosen ?? "");
  const [state, setState] = useState<"saved" | "failed" | null>(null);
  const options = [...new Set([...(chosen ? [chosen] : []), ...(live?.all ?? [])])].sort();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const r = await save(zone || null);
    setState(r.problem ? "failed" : "saved");
    if (!r.problem) await refresh();
  };
  return (
    <form onSubmit={(e) => void submit(e)} className={look.fields}>
      <label className={look.label}>
        {t.timeZone}
        <select
          className={look.field}
          value={zone}
          onChange={(e) => {
            setZone(e.target.value);
            setState(null);
          }}
        >
          <option value="">{t.timeZoneDevice(live?.device ?? null)}</option>
          {options.map((z) => (
            <option key={z} value={z}>
              {z.replaceAll("_", " ")}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className={look.button}>
        {t.timeZoneSave}
      </button>
      {state ? (
        <span role={state === "failed" ? "alert" : "status"} className={state === "failed" ? look.error : look.note}>
          {state === "failed" ? t.failed : t.saved}
        </span>
      ) : null}
    </form>
  );
}

/**
 * Passkeys. Better Auth adds one only to a session made within the last day, so an older one is told to sign in again; closing the
 * browser's dialog is no error.
 */
export function Passkeys({ account, actions }: { account: Pick<AccountData, "passkeys">; actions: Pick<AccountActions, "refresh"> }) {
  const { t, look, stamp } = useAccount();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const done = async (e: object | null | undefined) => {
    setError(!e || passkeyClosed(e) ? null : codeOf(e) === "SESSION_NOT_FRESH" ? t.passkeyStale : t.failed);
    if (!e) await actions.refresh();
    return !e;
  };
  const add = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const r = await authClient.passkey.addPasskey({ name: name.trim() || t.passkeyUnnamed });
    setBusy(false);
    if (await done(r?.error)) setName("");
  };
  return (
    <Card id="account-passkeys" title={t.passkeysTitle} intro={t.passkeysIntro} error={error}>
      {account.passkeys.length === 0 ? <p className={look.note}>{t.passkeysNone}</p> : null}
      <ul className={look.list}>
        {account.passkeys.map((p) => (
          <Row key={p.id} name={p.name || t.passkeyUnnamed} detail={p.createdAt ? t.since(stamp(p.createdAt)) : undefined}>
            <button
              type="button"
              className={look.button}
              aria-label={t.removeOf(p.name || t.passkeyUnnamed)}
              onClick={() => void authClient.passkey.deletePasskey({ id: p.id }).then((r) => done(r.error))}
            >
              {t.remove}
            </button>
          </Row>
        ))}
      </ul>
      <form onSubmit={(e) => void add(e)} className={look.fields}>
        <label className={look.label}>
          {t.passkeyName}
          <input className={look.field} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <button type="submit" className={look.button} disabled={busy}>
          {t.passkeyAdd}
        </button>
      </form>
    </Card>
  );
}

/** Where the person is signed in: a number, and the way out, here or everywhere else. */
export function Sessions({
  account,
  actions,
  signInPage,
}: {
  account: Pick<AccountData, "otherSessions">;
  actions: Pick<AccountActions, "refresh">;
  signInPage: string;
}) {
  const { t, look } = useAccount();
  const [error, setError] = useState<string | null>(null);
  const leave = async () => {
    const r = await authClient.signOut();
    // A full load, so nothing a router kept of the signed-in pages is left in this tab.
    if (r.error) setError(t.failed);
    else window.location.assign(signInPage);
  };
  const leaveOthers = async () => {
    const r = await authClient.revokeOtherSessions();
    setError(r.error ? t.failed : null);
    if (!r.error) await actions.refresh();
  };
  return (
    <Card id="account-sessions" title={t.sessionsTitle} intro={t.sessionsOthers(account.otherSessions)} error={error}>
      <div className={look.fields}>
        <button type="button" className={look.button} onClick={() => void leave()}>
          {t.signOut}
        </button>
        {account.otherSessions > 0 ? (
          <button type="button" className={look.button} onClick={() => void leaveOthers()}>
            {t.signOutOthers}
          </button>
        ) : null}
      </div>
    </Card>
  );
}

/** The MCP clients and scripts the person allowed; ending one refuses its tokens at the next call. */
export function Assistants({
  account,
  actions,
  endpoint,
}: {
  account: Pick<AccountData, "connections">;
  actions: Pick<AccountActions, "endConnection">;
  endpoint: string;
}) {
  const { t, look, stamp } = useAccount();
  const [error, setError] = useState<string | null>(null);
  return (
    <Card id="account-assistants" title={t.assistantsTitle} intro={t.assistantsIntro(endpoint)} error={error}>
      {account.connections.length === 0 ? <p className={look.note}>{t.assistantsNone}</p> : null}
      <ul className={look.list}>
        {account.connections.map((c) => (
          <Row key={c.id} name={c.client_name} detail={t.since(stamp(c.created_at))}>
            <button
              type="button"
              className={look.button}
              aria-label={t.disconnectOf(c.client_name)}
              onClick={() => void actions.endConnection(c.id).then((r) => setError(problemText(t, r.problem)))}
            >
              {t.disconnect}
            </button>
          </Row>
        ))}
      </ul>
    </Card>
  );
}

const DAYS = [30, 90, 365];

/** API tokens for scripts. A new one is shown once, here, to copy. */
export function Tokens({
  account,
  actions,
  endpoint,
}: {
  account: Pick<AccountData, "tokens">;
  actions: Pick<AccountActions, "createToken" | "revokeToken">;
  endpoint: string;
}) {
  const { t, look, stamp } = useAccount();
  const [name, setName] = useState("");
  const [scope, setScope] = useState<"read" | "read+write">("read");
  const [days, setDays] = useState("90");
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<{ id: string; name: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const create = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const r = await actions.createToken({ name, scope, expiresInDays: days === "" ? null : Number(days) });
    setBusy(false);
    setMade("token" in r ? r.token : null);
    setError("token" in r ? null : problemText(t, r.problem));
    if ("token" in r) setName("");
  };
  return (
    <Card id="account-tokens" title={t.tokensTitle} intro={t.tokensIntro(endpoint)} error={error}>
      {account.tokens.length === 0 ? <p className={look.note}>{t.tokensNone}</p> : null}
      <ul className={look.list}>
        {account.tokens.map((k) => (
          <Row
            key={k.id}
            name={k.name}
            detail={[
              t.tokenScopes[k.scope],
              k.last_used_at ? t.tokenUsed(stamp(k.last_used_at)) : t.tokenUnused,
              ...(k.expires_at ? [t.tokenEnds(stamp(k.expires_at))] : []),
            ].join(" · ")}
          >
            <button type="button" className={look.button} aria-label={t.revokeOf(k.name)} onClick={() => setRevoking({ id: k.id, name: k.name })}>
              {t.revoke}
            </button>
          </Row>
        ))}
      </ul>
      <form onSubmit={(e) => void create(e)} className={look.fields}>
        <label className={look.label}>
          {t.tokenName}
          <input className={look.field} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className={look.label}>
          {t.tokenScope}
          <select className={look.field} value={scope} onChange={(e) => setScope(e.target.value === "read" ? "read" : "read+write")}>
            <option value="read">{t.tokenScopes.read}</option>
            <option value="read+write">{t.tokenScopes["read+write"]}</option>
          </select>
        </label>
        <label className={look.label}>
          {t.tokenDays}
          <select className={look.field} value={days} onChange={(e) => setDays(e.target.value)}>
            {DAYS.map((d) => (
              <option key={d} value={d}>
                {t.tokenDaysOf(d)}
              </option>
            ))}
            <option value="">{t.tokenForever}</option>
          </select>
        </label>
        <button type="submit" className={look.button} disabled={busy}>
          {t.tokenCreate}
        </button>
      </form>
      {made ? (
        <div role="status" className={look.token}>
          <p>{t.tokenOnce}</p>
          <code>{made}</code>
        </div>
      ) : null}
      <ConfirmDialog
        open={revoking !== null}
        title={revoking ? t.revokeOf(revoking.name) : ""}
        text={revoking ? t.revokeConfirm(revoking.name) : ""}
        confirm={t.revoke}
        cancel={t.cancel}
        look={look}
        onClose={() => setRevoking(null)}
        onConfirm={() => {
          const { id } = revoking!;
          setRevoking(null);
          void actions.revokeToken(id).then((r) => setError(problemText(t, r.problem)));
        }}
      />
    </Card>
  );
}
