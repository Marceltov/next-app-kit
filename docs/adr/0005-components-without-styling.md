# 5. Components move into the kit, styling doesn't

Date: 2026-11-30. Status: accepted. Widens ADR 0004, and replaces "UI components" under "Not moved" in ADR 0003.

## Decision

A component that apps copy for its behaviour (focus, keyboard, ARIA) lives in `next-app-kit-ui`: first `Dialog`, `ConfirmDialog` and `Tabs`, which in preview and portfolio differed in class names only. It brings no class name; the app gives them by what they are for (`look`), and keeps its words. What needs no account needs no `AccountLook` either, so each takes its `look` as a prop, and an app wraps it once with its own.
