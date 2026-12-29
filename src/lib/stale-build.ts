import * as Sentry from "@sentry/react";

// After a deploy, a tab that is still open runs the old build, whose lazily
// loaded files are gone. Vite then fires vite:preloadError. Report it, then
// reload to get the current build.
const KEY = "gallery:stale-build-reload";
const MIN_GAP_MS = 60_000;

// False when we reloaded a moment ago (so reloading does not help) or when
// that can't be remembered: the error screen then stays up, no reload loop.
function mayReload(): boolean {
  try {
    if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < MIN_GAP_MS) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
    return true;
  } catch {
    return false;
  }
}

export function initStaleBuildReload() {
  window.addEventListener("vite:preloadError", (event) => {
    // No preventDefault(): the import would resolve to undefined and crash
    // with a misleading error. Sentry skips the same error object if the
    // error boundary reports it again.
    Sentry.captureException(event.payload, { tags: { stale_build: "true" } });
    // Waits until the report is stored; it is delivered after the reload.
    if (mayReload()) void Sentry.flush(2000).then(() => window.location.reload());
  });
}
