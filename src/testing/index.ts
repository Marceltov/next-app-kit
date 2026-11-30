// next-app-kit/testing: Sesamcp's, with checkPeers over both libraries: the kit's peers and Sesamcp's are the same packages, and an app
// that sets `legacy-peer-deps=true` could get either pair out of step.
import { checkPeers as check } from "sesamcp/testing";

export * from "sesamcp/testing";
export { checkRoutesMirrorTools, type RouteReason } from "./routes.js";

/** Throws, naming every mismatch, when a peer of the kit or of Sesamcp is installed at another version than theirs. */
export function checkPeers(appDir: string = process.cwd()): void {
  check(appDir, "next-app-kit");
  check(appDir, "sesamcp");
}
