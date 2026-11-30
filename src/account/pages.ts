// The sign-in and the consent page without their markup: what each shows for a request, or where the request goes instead. An app's page
// follows `redirect` and hands the rest to <SignInPage> and <ConsentPage> (next-app-kit-ui) as it is.
import {
  clientNameFor,
  personOf,
  refusedSignIn,
  safeNext,
  signInMethods,
  type Auth,
  type MailTexts,
  type RefusedSignIn,
  type SignInSettings,
} from "sesamcp/signin";

export type Query = Record<string, string | string[] | undefined>;

const searchOf = (query: Query): string => {
  const out = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) for (const one of Array.isArray(v) ? v : v === undefined ? [] : [v]) out.append(k, one);
  return out.toString();
};

// During an MCP client's or a script's OAuth sign-in Better Auth sends the browser with a signed query.
const signed = (query: Query) => typeof query.sig === "string";

export type SignInView = {
  methods: { email: boolean; passkey: boolean; providers: { id: string; label: string }[] };
  next: string;
  signInPage: string;
  refused: RefusedSignIn | null;
  /** An assistant or a script is waiting for this sign-in. */
  forAssistant: boolean;
};

/** Someone already signed in goes on to `next`, except during an OAuth sign-in, where Better Auth asked for this page. */
export async function signInView(
  headers: Headers,
  query: Query,
  o: { auth: Auth; signIn: SignInSettings; signInPage: string },
): Promise<{ redirect: string } | { view: SignInView }> {
  const next = safeNext(query.next);
  const forAssistant = signed(query);
  if (!forAssistant && (await personOf(headers, o.auth, o.signIn.devUser))) return { redirect: next };
  const { email, passkey, providers } = signInMethods(o.signIn);
  return {
    view: {
      methods: { email, passkey, providers: providers.map(({ id, label }) => ({ id, label })) },
      next,
      signInPage: o.signInPage,
      refused: refusedSignIn(query, o.signIn),
      forAssistant,
    },
  };
}

export type ConsentView = { client: string | null; email: string };

/**
 * It needs a real session: the dev user can't consent. Without one the signed query goes to the sign-in page as it is, so the authorization
 * goes on after it and the mail holds no link; a query that isn't signed comes back here as `next`.
 */
export async function consentView(
  headers: Headers,
  query: Query,
  o: { auth: Auth; signInPage: string; consentPage?: string },
): Promise<{ redirect: string } | { view: ConsentView }> {
  const person = await personOf(headers, o.auth);
  if (!person) {
    const search = signed(query) ? searchOf(query) : new URLSearchParams({ next: `${o.consentPage ?? "/consent"}?${searchOf(query)}` }).toString();
    return { redirect: `${o.signInPage}?${search}` };
  }
  const clientId = typeof query.client_id === "string" ? query.client_id : "";
  return { view: { email: person.email, client: (clientId && (await clientNameFor(headers, clientId, o.auth))) || null } };
}

/** The sign-in mail in English and German, for `openAuth`'s `texts`. The first language is the one used when none fits. */
export function mailTexts(appName: string): Record<"en" | "de", MailTexts> {
  const lines = (...all: (string | undefined)[]) => all.filter((l) => l !== undefined).join("\n\n");
  return {
    en: {
      subject: (code) => `${code} is your ${appName} sign-in code`,
      body: (code, link) =>
        lines(
          `Your sign-in code for ${appName}: ${code}`,
          "Type it into the sign-in page that asked for it.",
          link && `Or open this link to sign in:\n\n${link}`,
          "It works once, for a few minutes. If you didn't ask for it, ignore this mail.",
        ),
    },
    de: {
      subject: (code) => `${code} ist dein Anmeldecode für ${appName}`,
      body: (code, link) =>
        lines(
          `Dein Anmeldecode für ${appName}: ${code}`,
          "Gib ihn auf der Anmeldeseite ein, die danach gefragt hat.",
          link && `Oder öffne diesen Link zum Anmelden:\n\n${link}`,
          "Er gilt einmal und nur ein paar Minuten. Hast du ihn nicht angefordert, ignoriere diese Mail.",
        ),
    },
  };
}
