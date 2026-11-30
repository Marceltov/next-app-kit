# 4. The sign-in, consent and account pages come from the kit

Date: 2026-11-30. Status: accepted. Replaces "the kit ships no UI" in ADR 0001 and "Not moved: UI components" in ADR 0003.

## Context

Every app has an account page, a sign-in page, a consent page and a sign-in mail over the same parts of the kit (name, passkeys, sessions, connected clients, API tokens), each written again. What is easy to get wrong is the same everywhere: a passkey needs a session of the last day, a closed browser dialog is no error, a passkey during an MCP sign-in goes on with the authorization, a token is shown once. What differs is the look and some words.

## Options

1. The server part and React hooks only; each app writes the cards.
2. Whole cards that the app lays out and dresses with its class names.
3. A finished page with a theme.

## Decision

Option 2. `next-app-kit/account` is the server part: everything the page shows in one call, and the actions, each asking for the session itself. `next-app-kit-ui` is the cards and the sign-in form, with German and English words an app may put its own over. The sign-in and consent pages are there the same way: `signInView` and `consentView` decide what a request sees or where it goes, `<SignInPage>` and `<ConsentPage>` show it, and `mailTexts` writes the mail. An app keeps the frame around them, the account page's layout and its own cards. They were taken from the planner.

The cards are a package of their own (`ui/`, released beside the kit under the same version): an app with an `instrumentation.ts` lists the kit in `serverExternalPackages`, and Next.js gives a package listed there the React of `node_modules`, not its own, so rendering on the server fails (`Cannot read properties of null (reading 'useContext')`) and the browser quietly renders instead. A "use client" file of the app around it does not help. The example lists the kit there in its end-to-end tests, which check the server's HTML.

## Consequences

- A fix to these flows reaches every app as a version bump, and their end-to-end tests run once, here.
- The kit carries React, words and accessibility. Better Auth's browser client comes from `next-app-kit-ui`, so an app has no copy.
- An app installs two tarballs of the same version; npm refuses a mix (`next-app-kit` is an exact peer of the cards).
