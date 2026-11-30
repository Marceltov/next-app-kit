import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { signInView, type Query } from "next-app-kit/account";
import { AccountLook, SignInPage } from "next-app-kit-ui";
import { app, SIGN_IN_PAGE } from "@/backend/app";

export default async function SignIn({ searchParams }: { searchParams: Promise<Query> }) {
  // Headers first: reading them makes the page render per request, so `next build` never opens the app.
  const h = await headers();
  const { auth, signIn } = (await app()).rest;
  const shown = await signInView(h, await searchParams, { auth, signIn, signInPage: SIGN_IN_PAGE });
  if ("redirect" in shown) redirect(shown.redirect);
  return (
    <main>
      <AccountLook lang="en">
        <SignInPage appName="Minimal" view={shown.view} />
      </AccountLook>
    </main>
  );
}
