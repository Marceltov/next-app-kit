import { Parts } from "./Parts";

// next-app-kit-ui's parts that need no account: tabs and dialogs.
export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  return <Parts initial={(await searchParams).tab ?? "one"} />;
}
