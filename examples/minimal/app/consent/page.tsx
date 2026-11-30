import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { consentView, type Query } from "next-app-kit/account";
import { AccountLook, ConsentPage } from "next-app-kit-ui";
import { auth, SIGN_IN_PAGE } from "@/backend/app";

// Better Auth sends the signed-in person here, during an MCP client's or a script's OAuth sign-in, with the client in a signed query.
export default async function Consent({ searchParams }: { searchParams: Promise<Query> }) {
  // Headers first: reading them makes the page render per request, so `next build` never opens the app.
  const h = await headers();
  const shown = await consentView(h, await searchParams, { auth: await auth(), signInPage: SIGN_IN_PAGE });
  if ("redirect" in shown) redirect(shown.redirect);
  return (
    <main>
      <AccountLook lang="en">
        <ConsentPage appName="Minimal" view={shown.view} />
      </AccountLook>
    </main>
  );
}
