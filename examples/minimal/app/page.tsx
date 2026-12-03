import { headers } from "next/headers";
import Link from "next/link";
import { display, stamp } from "next-app-kit/display";
import { personOf } from "next-app-kit/signin";
import { auth } from "@/backend/app";
import { FORMAT } from "./display";
import { ClientDate, ThemeSwitch } from "./Shown";

// A fixed moment, written by the server and by the browser: both must read the same.
const MOMENT = "2026-12-03T18:14:05.000Z";

// Who is signed in, and the way to their own page.
export default async function Home() {
  const h = await headers();
  const person = await personOf(h, await auth());
  const { timeZone } = await display(h, await auth());
  return (
    <main>
      <h1>Minimal</h1>
      {person ? (
        <>
          <p>Signed in as {person.email}</p>
          <Link href="/account">Account</Link>
        </>
      ) : (
        <p>Not signed in.</p>
      )}
      <p data-testid="zone">{timeZone}</p>
      <p data-testid="server-date">{stamp("en", timeZone, "long", FORMAT)(MOMENT)}</p>
      <ClientDate at={MOMENT} />
      <ThemeSwitch />
    </main>
  );
}
