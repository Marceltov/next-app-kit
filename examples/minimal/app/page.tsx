import { headers } from "next/headers";
import Link from "next/link";
import { personOf } from "next-app-kit/signin";
import { auth } from "@/backend/app";

// Who is signed in, and the way to their own page.
export default async function Home() {
  const person = await personOf(await headers(), await auth());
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
    </main>
  );
}
