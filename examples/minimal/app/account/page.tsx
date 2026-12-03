import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { accountData } from "next-app-kit/account";
import { auth, SIGN_IN_PAGE } from "@/backend/app";
import { AccountLook, Assistants, Passkeys, Profile, Sessions, Tokens } from "next-app-kit-ui";
import * as actions from "./actions";

// A person's own page: the kit's cards, laid out and dressed by the app (here with no style at all). Their dates follow the root layout's
// <DisplaySettings>; with saveTimeZone, the Profile card lets the person choose their time zone.
export default async function AccountPage() {
  const account = await accountData(await headers(), await auth());
  if (!account) redirect(`${SIGN_IN_PAGE}?next=/account`);
  const { createToken, revokeToken, endConnection, saveTimeZone, refresh } = actions;
  const all = { createToken, revokeToken, endConnection, saveTimeZone, refresh };
  return (
    <main>
      <h1>Account</h1>
      <AccountLook lang="en">
        <Profile account={account} actions={all} />
        <Passkeys account={account} actions={all} />
        <Sessions account={account} actions={all} signInPage={SIGN_IN_PAGE} />
        <Assistants account={account} actions={all} endpoint="/mcp" />
        <Tokens account={account} actions={all} endpoint="/api/v1" />
      </AccountLook>
    </main>
  );
}
