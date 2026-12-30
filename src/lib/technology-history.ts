import { useEffect, useState } from "react";
import type { App } from "@/lib/apps";
import { REGISTRY, type Registry } from "@/lib/technology";

// How many apps named which library at the end of each quarter (public/technology-history.json, made by
// scripts/technology-history.mjs).

interface AppHistory {
  repo: string;
  /** The app counts from this day on. */
  start: string;
  /** The last day of each quarter on which somebody worked on it. */
  worked: string[];
  commits: [sha: string, day: string][];
  /** Library → the commits it came and went with, in turn; ~i when it stayed for development only. */
  libs: Record<string, number[]>;
}
interface HistoryFile {
  read: string;
  apps: Record<string, AppHistory>;
}

const get = <T,>(url: string): Promise<T> =>
  fetch(url).then((r) => {
    if (!r.ok) throw new Error(String(r.status));
    return r.json() as Promise<T>;
  });
let file: Promise<[HistoryFile, ReasonsFile | undefined]> | undefined;
const load = () =>
  (file ??= Promise.all([
    get<HistoryFile>("/technology-history.json"),
    get<ReasonsFile>("/technology-reasons.json").catch(() => undefined), // the history is worth showing without them
  ]).catch((e) => {
    file = undefined; // try again next time
    throw e;
  }));

/** Why a library came or went (public/technology-reasons.json, made by scripts/technology-reasons.mjs). */
export interface Reason {
  /** said: by somebody; shown: by the change itself; context: true of the library in general; saw: a fact, not a reason. */
  kind: "said" | "shown" | "context" | "saw";
  sentence: string;
  person: string;
  source: string;
  url: string;
  day: string;
  room?: string;
}
interface ReasonsFile {
  sources: string[];
  /** repository and commit, libraries, kind, sentence, person, source, link, day, chat room */
  reasons: [string, string[], number, string, string, number, string, string, string?][];
}
const KINDS: Reason["kind"][] = ["said", "shown", "context", "saw"];

export interface Change {
  day: string;
  url: string;
  reason?: Reason;
}
/** One time an app used a library. */
export interface Use {
  app: App;
  from: Change;
  /** It was there when the app began. */
  sinceStart: boolean;
  to?: Change & { development: boolean };
}
/** `all`: apps that named it at the end of each quarter; `active`: of these, the apps still worked on then. */
export interface Counts {
  all: number[];
  active: number[];
}
export interface Library extends Counts {
  key: string;
  name: string;
  uses: Use[];
}
export interface History {
  /** The ends of the quarters; the last one is the day the repositories were read. */
  quarters: string[];
  apps: Counts;
  libraries: Library[];
  /** The last day somebody worked on an app. */
  worked: Map<string, string>;
}

function quartersUntil(from: string, read: string): string[] {
  const out: string[] = [];
  for (let y = Number(from.slice(0, 4)); ; y++)
    for (const until of ["03-31", "06-30", "09-30", "12-31"]) {
      if (`${y}-${until}` >= read) return [...out, read];
      if (`${y}-${until}` >= from) out.push(`${y}-${until}`);
    }
}
export const end = <T,>(list: T[]): T => list[list.length - 1];
/** Where a list last meets a condition; -1 when it never does. */
export function lastWhere<T>(list: T[], test: (item: T, i: number) => boolean): number {
  let i = list.length - 1;
  while (i >= 0 && !test(list[i], i)) i--;
  return i;
}
const yearBefore = (day: string) => `${Number(day.slice(0, 4)) - 1}${day.slice(4)}`;

function read(data: HistoryFile, why: ReasonsFile | undefined, list: App[]): History {
  const reasons = new Map<string, Reason>();
  for (const [commit, libs, kind, sentence, person, source, url, day, room] of why?.reasons ?? [])
    for (const lib of libs) reasons.set(`${commit} ${lib}`, { kind: KINDS[kind], sentence, person, source: why!.sources[source], url, day, room });
  const known = list.filter((a) => data.apps[a.id]);
  const first = known.map((a) => data.apps[a.id].start).sort()[0] ?? data.read;
  const quarters = quartersUntil(first, data.read);
  const empty = (): Counts => ({ all: quarters.map(() => 0), active: quarters.map(() => 0) });
  const apps = empty();
  const libraries = new Map<string, Library>();
  const worked = new Map<string, string>();
  for (const app of known) {
    const h = data.apps[app.id];
    worked.set(app.id, end(h.worked) ?? h.start);
    // A commit in the 12 months before.
    const active = quarters.map((q) => h.worked.some((d) => d <= q && d > yearBefore(q)));
    quarters.forEach((q, i) => {
      if (q < h.start) return;
      apps.all[i]++;
      if (active[i]) apps.active[i]++;
    });
    const change = (i: number, key: string): Change => {
      const [sha, day] = h.commits[i < 0 ? ~i : i];
      return { day, url: `${h.repo}${h.repo.startsWith("https://github.com/") ? "" : "/-"}/commit/${sha}`, reason: reasons.get(`${h.repo} ${sha} ${key}`) };
    };
    for (const [key, changes] of Object.entries(h.libs)) {
      let lib = libraries.get(key);
      if (!lib) libraries.set(key, (lib = { key, name: key.slice(key.indexOf(":") + 1), uses: [], ...empty() }));
      for (let i = 0; i < changes.length; i += 2) {
        const from = change(changes[i], key);
        const to = i + 1 < changes.length ? { ...change(changes[i + 1], key), development: changes[i + 1] < 0 } : undefined;
        lib.uses.push({ app, from, sinceStart: from.day === h.start, to });
        quarters.forEach((q, j) => {
          if (q < from.day || (to && q >= to.day)) return;
          lib.all[j]++;
          if (active[j]) lib.active[j]++;
        });
      }
    }
  }
  // The same name in two registries is two libraries, e.g. rdflib for JavaScript and for Dart.
  const names = new Map<string, number>();
  for (const l of libraries.values()) names.set(l.name, (names.get(l.name) ?? 0) + 1);
  for (const l of libraries.values()) if (names.get(l.name)! > 1) l.name += ` (${REGISTRY[l.key.split(":")[0] as Registry]})`;
  return { quarters, apps, libraries: [...libraries.values()], worked };
}

/** The history of these apps; `failed` when it could not be loaded. */
export function useTechnologyHistory(list: App[]): { history?: History; failed: boolean } {
  const [history, setHistory] = useState<History>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    load().then(
      ([d, why]) => alive && setHistory(read(d, why, list)),
      () => alive && setFailed(true)
    );
    return () => {
      alive = false;
    };
  }, [list]);
  return { history, failed };
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "2021-03-14" → "March 2021" or "Mar 2021" */
export const month = (day: string, short = false) => {
  const name = MONTHS[Number(day.slice(5, 7)) - 1];
  return `${short ? name.slice(0, 3) : name} ${day.slice(0, 4)}`;
};

const highest = (n: number[]) => Math.max(0, ...n);

/** Most used first, then those that once were used most. */
export const mostUsed = (which: keyof Counts) => (a: Library, b: Library) => end(b[which]) - end(a[which]) || highest(b[which]) - highest(a[which]) || a.name.localeCompare(b.name);

/** The libraries that had the most apps at some time: today's favourites and those of before. */
export const everPopular = (libs: Library[]) => [...libs].sort((a, b) => highest(b.active) - highest(a.active) || end(b.active) - end(a.active) || a.name.localeCompare(b.name));

const and = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${end(names)}`);
const FEW = 3;

/** Where the apps that dropped a library went on the same day: "4 of the 5 apps that dropped it took up … the same day." */
export function wentTo(lib: Library, libs: Library[]): string | undefined {
  const gone = lib.uses.filter((u) => u.to && !u.to.development);
  const [next] = libs
    .filter((l) => l !== lib)
    .map((l) => ({ l, n: gone.filter((g) => l.uses.some((u) => u.app === g.app && u.from.day === g.to!.day)).length }))
    .sort((a, b) => b.n - a.n);
  if (!next || next.n < FEW || next.n * 2 <= gone.length) return;
  return `${next.n === gone.length ? `All ${next.n}` : `${next.n} of the ${gone.length}`} apps that dropped it took up ${next.l.name} the same day.`;
}

/** What the numbers say, in a sentence or two. */
export function finding(history: History, libs: Library[], which: keyof Counts): { text: string; about?: Reason }[] {
  const { quarters } = history;
  const last = quarters.length - 1;
  const top = Math.max(0, ...libs.map((l) => l[which][last]));
  if (top < FEW) return [];
  const leaders = libs.filter((l) => l[which][last] === top).sort(mostUsed(which));
  const names = leaders.length > 3 ? `${leaders.length} libraries lead` : `${and(leaders.map((l) => l.name))} ${leaders.length > 1 ? "lead" : "leads"}`;
  const out: { text: string; about?: Reason }[] = [{ text: `${names} today, ${leaders.length > 1 ? "each " : ""}in ${top} of ${history.apps[which][last]} apps.` }];

  // Who led for the longest time before, and since when a leader of today is ahead for good.
  const led = new Map<Library, number>();
  quarters.forEach((_, i) => {
    const max = Math.max(...libs.map((l) => l[which][i]));
    if (max >= FEW) for (const l of libs) if (l[which][i] === max && !leaders.includes(l)) led.set(l, (led.get(l) ?? 0) + 1);
  });
  const before = [...led].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (before) {
    const passed = leaders
      .map((l) => ({ l, at: lastWhere(quarters, (_, i) => l[which][i] <= before[which][i]) + 1 }))
      .sort((a, b) => a.at - b.at)[0];
    const peak = highest(before[which]);
    out.push({
      text: `${before.name} led before, with up to ${peak} apps in ${quarters[before[which].lastIndexOf(peak)].slice(0, 4)}, until ${passed.l.name} passed it in ${quarters[passed.at].slice(0, 4)}.`,
      // What is known of the library itself, not why these apps left it.
      about: before.uses.map((u) => u.to?.reason).find((r) => r?.kind === "context"),
    });
  }

  // The biggest change in the last two years, up and down.
  const change = (l: Library) => l[which][last] - l[which][Math.max(0, last - 8)];
  const most = [...libs].sort((a, b) => change(b) - change(a) || mostUsed(which)(a, b))[0];
  if (most && change(most) >= FEW) {
    // Nine apps by the same two makers are something else than nine makers.
    const users = most.uses.filter((u) => !u.to).map((u) => (u.app.authors ?? []).filter((a) => a.role !== "provider").map((a) => a.name));
    const makers = [...new Set(users.flat())].sort();
    const by = makers.length < FEW && users.every((u) => u.length) ? `, all made by ${and(makers)}` : "";
    out.push({ text: `${most.name} gained the most in the last two years: from ${most[which][last - 8]} to ${most[which][last]} apps${by}.` });
  }
  return out;
}
