import type { App } from "@/lib/apps";

// Where a step can be opened in the app itself. Written by hand from what is recorded: the scripts that took the
// journeys' pictures (which address they opened right before the picture) and the journeys' own words ("Open /insights").
// Only addresses without anything personal in them; everything else opens the app's start page. No guesses.

/** Journey → address below the app's site → the states of the journey that this address shows. */
const SCREENS: Record<string, Record<string, string[]>> = {
  "happy-track": { "#/today": ["app-signedin"], "#/settings": ["settings-signedin"] },
  leptum: { insights: ["insights-top"] },
  "pack-me-up": {
    "#/view-lists": ["app-in", "lists-page"],
    "#/create-packing-list": ["create-form"],
    "#/manage-questions": ["questions-page"],
    "#/wizard": ["wizard-form"],
    "#/sharing": ["sharing-overview"],
    "#/backups": ["backups-list"],
  },
  "tired-bike": { terms: ["info-terms"] },
  umai: { viewer: ["viewer-form"] },
};
/** The web app is not at the start of its site. */
const STARTS: Record<string, string> = { proxion: "app/" };
/** The gallery's address is a website about the app, not the app. */
const ABOUT = new Set(["podcal", "podos-browser", "solid-share"]);
/** The app on the web is an older version than the one the journey describes. */
const OLDER = new Set(["keypod"]);

const slugOf = (step: string) => step.split(":")[2] ?? "";
export const screensOf = (step: string) => Object.values(SCREENS[slugOf(step)] ?? {}).flat().map((s) => `urn:ujg:${slugOf(step)}:${s}`);

export type Door = {
  url: string;
  label: string;
  /** exact: this very step. page: the screen the step is on. start: the start of the app. older: its start, but this step isn't in the version there. about: not the app itself. */
  to: "exact" | "page" | "start" | "older" | "about";
};
const CODE = /^(github|gitlab|codeberg)\./;
const web = (url?: string) => (url && URL.canParse(url) && /^https?:$/.test(new URL(url).protocol) ? new URL(url) : undefined);

/** The way into the app for a step: `from` is the state with an address of its own that the way there starts at. */
export function doorTo(app: App, step: string, from?: string): Door | undefined {
  const site = web(app.landingPage), code = web(app.repository), slug = slugOf(step);
  if (!site || CODE.test(site.host)) {
    const page = site ?? code;
    return page && { url: page.href, label: page.host === "github.com" ? "Code on GitHub" : `Code on ${page.host}`, to: "about" };
  }
  if (ABOUT.has(slug)) return { url: site.href, label: `Website of ${app.name}`, to: "about" };
  // Below the folder of the start page, so never another site.
  const root = new URL("./", site.href.replace(/[?#].*$/, "")), name = from?.split(":").pop();
  const path = name && Object.entries(SCREENS[slug] ?? {}).find(([, states]) => states.includes(name))?.[0];
  if (path) return { url: new URL(path, root).href, label: `Open in ${app.name}`, to: from === step ? "exact" : "page" };
  return { url: STARTS[slug] ? new URL(STARTS[slug], root).href : site.href, label: `Open in ${app.name}`, to: OLDER.has(slug) ? "older" : "start" };
}
