import { Parser, type Quad, type Term } from "n3";

// What an app changed in someone's pod. Pods don't record which app wrote
// something, so the gallery remembers the pod before the app is used and
// compares it afterwards. Reads only; nothing is written to the pod.

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export type FileState = { modified?: string; size?: number; type?: string; text?: string };
export type Snapshot = {
  root: string;
  takenAt: string;
  /** The top-level folders looked at. */
  folders: string[];
  /** Top-level folders left out on purpose. */
  skipped?: string[];
  files: Record<string, FileState>;
  /** Folder → its own sharing rules (Turtle); null when it has none. */
  sharing: Record<string, string | null>;
  /** Folders that could not be read: nothing is claimed about what is in them. */
  unread: string[];
};

export type Fact = { s: string; p: string; o: string; literal: boolean };
export type Detail =
  | { kind: "facts"; added: Fact[]; removed: Fact[] }
  | { kind: "lines"; added: string[]; removed: string[] }
  /** Written again with the same content. */
  | { kind: "same" }
  /** Not a text, too large, or not readable. */
  | { kind: "none" };
export type FileChange = { url: string; what: "created" | "changed" | "deleted"; detail: Detail };
export type SharingChange = { url: string; added: string[]; removed: string[] };
export type Changes = { files: FileChange[]; sharing: SharingChange[]; unread: string[]; looked: number };

const LDP = "http://www.w3.org/ns/ldp#";
const ACL = "http://www.w3.org/ns/auth/acl#";
const FOAF_AGENT = "http://xmlns.com/foaf/0.1/Agent";
const RDF_TYPE = "http://www.w3.org/1999/02/22-rdf-syntax-ns#type";
const MODIFIED = "http://purl.org/dc/terms/modified";
const SIZE = "http://www.w3.org/ns/posix/stat#size";
const MEDIA_TYPE = /^http:\/\/www\.w3\.org\/ns\/iana\/media-types\/(.+)#Resource$/;

const AT_ONCE = 8;
const MAX_FILE = 256 * 1024;
const MAX_TOTAL = 30 * 1024 * 1024;

const parse = (text: string, url: string): Quad[] => new Parser({ baseIRI: url }).parse(text);
const isFolder = (url: string) => url.endsWith("/");
const extension = (url: string) => /\.([a-z0-9]+)$/i.exec(new URL(url).pathname)?.[1].toLowerCase();

type Listing = { folders: string[]; files: Record<string, FileState>; aclUrl?: string };

async function list(fetch: Fetch, url: string, signal?: AbortSignal): Promise<Listing> {
  const r = await fetch(url, { headers: { Accept: "text/turtle" }, cache: "no-store", signal });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const quads = parse(await r.text(), url);
  const out: Listing = { folders: [], files: {}, aclUrl: aclLink(r, url) };
  for (const q of quads) {
    // Only what lies in this folder, whatever the listing says.
    if (q.predicate.value !== `${LDP}contains` || !q.object.value.startsWith(url) || q.object.value === url) continue;
    if (isFolder(q.object.value)) out.folders.push(q.object.value);
    else out.files[q.object.value] = {};
  }
  for (const q of quads) {
    const file = out.files[q.subject.value];
    if (!file) continue;
    if (q.predicate.value === MODIFIED) file.modified = q.object.value;
    if (q.predicate.value === SIZE) file.size = Number(q.object.value);
    const type = q.predicate.value === RDF_TYPE && MEDIA_TYPE.exec(q.object.value);
    if (type) file.type = type[1];
  }
  return out;
}

function aclLink(r: Response, url: string): string | undefined {
  const m = /<([^>]+)>\s*;[^,]*rel="?acl"?/.exec(r.headers.get("link") ?? "");
  return m ? new URL(m[1], url).href : undefined;
}

const TEXT_TYPE = /^text\/|json|turtle|n-triples|n-quads|n3|xml|trig/;
const TEXT_EXTENSION = /^(ttl|jsonld|json|nt|n3|md|txt|csv|xml|html|svg|ics|vcf)$/;

function worthKeeping(url: string, f: FileState): boolean {
  if ((f.size ?? 0) > MAX_FILE) return false;
  if (f.type) return TEXT_TYPE.test(f.type);
  const ext = extension(url);
  return !ext || TEXT_EXTENSION.test(ext);
}

async function readText(fetch: Fetch, url: string, signal?: AbortSignal): Promise<{ text?: string; aclUrl?: string }> {
  const r = await fetch(url, { headers: { Accept: "text/turtle, */*;q=0.5" }, cache: "no-store", signal });
  if (!r.ok) return {};
  const aclUrl = aclLink(r, url);
  if (!TEXT_TYPE.test(r.headers.get("content-type") ?? "")) return { aclUrl };
  const text = await r.text();
  return { aclUrl, text: text.length > MAX_FILE ? undefined : text };
}

/** Runs jobs side by side; a job may add more. */
async function runAll(start: (() => Promise<void>)[], add: (queue: (() => Promise<void>)[]) => void) {
  const queue = [...start];
  add(queue);
  await new Promise<void>((resolve, reject) => {
    let running = 0;
    let failed = false;
    const next = () => {
      if (failed) return;
      if (!running && !queue.length) return resolve();
      while (running < AT_ONCE && queue.length) {
        running++;
        queue.shift()!().then(
          () => (running--, next()),
          (e) => ((failed = true), reject(e))
        );
      }
    };
    next();
  });
}

/** The folders directly in the pod, for choosing which to look at. */
export const topFolders = async (fetch: Fetch, root: string) => (await list(fetch, root)).folders.sort();

export type Progress = { folders: number; files: number };

/**
 * Walks the chosen folders. With `before`, texts are read again only for files
 * that may have changed.
 */
export async function takeSnapshot(
  fetch: Fetch,
  root: string,
  folders: string[],
  opts: { before?: Snapshot; onProgress?: (p: Progress) => void; signal?: AbortSignal } = {}
): Promise<Snapshot> {
  const { before, onProgress, signal } = opts;
  const snap: Snapshot = { root, takenAt: new Date().toISOString(), folders, files: {}, sharing: {}, unread: [] };
  const seen: Progress = { folders: 0, files: 0 };
  let total = 0;
  await runAll([], (queue) => {
    const visit = (url: string) => async () => {
      signal?.throwIfAborted();
      let here: Listing;
      try {
        here = await list(fetch, url, signal);
      } catch (e) {
        signal?.throwIfAborted();
        // Without the pod itself there is nothing to compare.
        if (url === root) throw e;
        snap.unread.push(url);
        return;
      }
      seen.folders++;
      for (const f of here.folders) if (url !== root || folders.includes(f)) queue.push(visit(f));
      if (here.aclUrl) queue.push(readSharing(url, here.aclUrl));
      for (const [file, state] of Object.entries(here.files)) {
        seen.files++;
        snap.files[file] = state;
        const old = before?.files[file];
        if (old && unchanged(old, state)) state.text = old.text;
        else if (worthKeeping(file, state)) queue.push(readFile(file, state, !!before && !old));
      }
      onProgress?.({ ...seen });
    };
    const readSharing = (url: string, aclUrl: string) => async () => {
      signal?.throwIfAborted();
      const r = await fetch(aclUrl, { headers: { Accept: "text/turtle" }, cache: "no-store", signal }).catch(() => undefined);
      signal?.throwIfAborted();
      if (r?.ok) snap.sharing[url] = await r.text();
      else if (r?.status === 404) snap.sharing[url] = null;
    };
    const readFile = (url: string, state: FileState, isNew: boolean) => async () => {
      signal?.throwIfAborted();
      const got = await readText(fetch, url, signal).catch(() => ({}) as Awaited<ReturnType<typeof readText>>);
      signal?.throwIfAborted();
      if (got.text !== undefined && total + got.text.length <= MAX_TOTAL) {
        total += got.text.length;
        state.text = got.text;
      }
      // A new file may come with its own sharing rules.
      if (isNew && got.aclUrl) queue.push(readSharing(url, got.aclUrl));
    };
    queue.push(visit(root));
  });
  return snap;
}

/** Says "unchanged" only when the pod gives a date to go by. */
const unchanged = (a: FileState, b: FileState) => !!a.modified && a.modified === b.modified && a.size === b.size;

// ------------------------------------------------------------------ compare

export function compare(before: Snapshot, after: Snapshot): Changes {
  const unread = [...new Set([...before.unread, ...after.unread])].sort();
  const known = (url: string) => !unread.some((u) => url.startsWith(u));
  const files: FileChange[] = [];
  for (const url of new Set([...Object.keys(before.files), ...Object.keys(after.files)])) {
    if (!known(url)) continue;
    const [a, b] = [before.files[url], after.files[url]];
    if (!a) files.push({ url, what: "created", detail: difference(url, "", b.text) });
    else if (!b) files.push({ url, what: "deleted", detail: difference(url, a.text, "") });
    else if (!unchanged(a, b)) {
      const detail = difference(url, a.text, b.text);
      // Without dates or texts nothing says that it changed.
      const dated = a.modified !== b.modified || a.size !== b.size;
      if (dated || detail.kind === "facts" || detail.kind === "lines") files.push({ url, what: "changed", detail });
    }
  }
  const sharing: SharingChange[] = [];
  for (const [url, now] of Object.entries(after.sharing)) {
    if (!known(url)) continue;
    const old = before.sharing[url];
    // Not known before, and not new either: say nothing.
    const isNew = isFolder(url) ? !Object.keys(before.sharing).includes(url) && !wasThere(before, url) : !before.files[url];
    if (old === undefined && !isNew) continue;
    const [a, b] = [rights(old, url), rights(now, url)];
    const added = b.filter((x) => !a.includes(x));
    const removed = a.filter((x) => !b.includes(x));
    if (added.length || removed.length) sharing.push({ url, added, removed });
  }
  const byUrl = (a: { url: string }, b: { url: string }) => a.url.localeCompare(b.url);
  return { files: files.sort(byUrl), sharing: sharing.sort(byUrl), unread, looked: Object.keys(after.files).length };
}

const wasThere = (s: Snapshot, folder: string) => folder === s.root || Object.keys(s.files).some((f) => f.startsWith(folder));

function difference(url: string, a: string | undefined, b: string | undefined): Detail {
  if (a === undefined || b === undefined) return { kind: "none" };
  if (a === b) return { kind: "same" };
  const [x, y] = [factsOf(a, url), factsOf(b, url)];
  if (x && y) {
    const added = [...y].filter(([k]) => !x.has(k)).map(([, f]) => f);
    const removed = [...x].filter(([k]) => !y.has(k)).map(([, f]) => f);
    return added.length || removed.length ? { kind: "facts", added, removed } : { kind: "same" };
  }
  return lineDifference(a, b);
}

/** The statements of a Turtle document by their content; undefined when it is something else. */
function factsOf(text: string, url: string): Map<string, Fact> | undefined {
  let quads: Quad[];
  try {
    quads = parse(text, url);
  } catch {
    return undefined;
  }
  const about = new Map<string, Quad[]>();
  for (const q of quads) if (q.subject.termType === "BlankNode") about.set(q.subject.value, [...(about.get(q.subject.value) ?? []), q]);
  // Blank nodes get new names on every read: go by what is said about them.
  const names = new Map<string, string>();
  const name = (t: Term, path: string[] = []): string => {
    if (t.termType === "Literal") return t.language ? `${t.value}@${t.language}` : t.value;
    if (t.termType !== "BlankNode") return t.value;
    if (path.includes(t.value)) return "[…]";
    const done = names.get(t.value);
    if (done) return done;
    const inside = (about.get(t.value) ?? []).map((q) => `${localName(q.predicate.value)} ${name(q.object, [...path, t.value])}`).sort();
    const text = `[${inside.join("; ")}]`;
    if (!path.length) names.set(t.value, text);
    return text;
  };
  const out = new Map<string, Fact>();
  for (const q of quads) {
    const f: Fact = { s: name(q.subject), p: q.predicate.value, o: name(q.object), literal: q.object.termType === "Literal" };
    const type = q.object.termType === "Literal" ? q.object.datatype.value : q.object.termType;
    out.set(JSON.stringify([f.s, f.p, f.o, type]), f);
  }
  return out;
}

export function localName(iri: string): string {
  if (iri === RDF_TYPE) return "type";
  const tail = /[^#/]+(?=[#/]?$)/.exec(iri)?.[0] ?? iri;
  try {
    return decodeURIComponent(tail);
  } catch {
    return tail;
  }
}

function lineDifference(a: string, b: string): Detail {
  let [x, y] = [a, b].map((t) => (t ? t.split(/\r?\n/) : []));
  while (x.length && y.length && x[0] === y[0]) (x = x.slice(1)), (y = y.slice(1));
  while (x.length && y.length && x.at(-1) === y.at(-1)) (x = x.slice(0, -1)), (y = y.slice(0, -1));
  if (x.length * y.length > 1_000_000) return { kind: "lines", removed: x, added: y };
  // Longest common subsequence, so that only the lines that differ are named.
  const t = Array.from({ length: x.length + 1 }, () => new Uint32Array(y.length + 1));
  for (let i = x.length - 1; i >= 0; i--)
    for (let j = y.length - 1; j >= 0; j--) t[i][j] = x[i] === y[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const [added, removed]: string[][] = [[], []];
  let [i, j] = [0, 0];
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i] === y[j]) i++, j++;
    else if (j >= y.length || (i < x.length && t[i + 1][j] >= t[i][j + 1])) removed.push(x[i++]);
    else added.push(y[j++]);
  }
  return added.length || removed.length ? { kind: "lines", added, removed } : { kind: "same" };
}

// ------------------------------------------------------------------ sharing

const MODES: Record<string, string> = { Read: "read", Append: "add to", Write: "change", Control: "decide who has access to" };

/** Sharing rules in words, such as "Anyone can read this folder and what is in it". */
export function rights(turtle: string | null | undefined, url: string): string[] {
  if (!turtle) return [];
  let quads: Quad[];
  try {
    quads = parse(turtle, url);
  } catch {
    return [];
  }
  const rules = new Map<string, Quad[]>();
  for (const q of quads) rules.set(q.subject.value, [...(rules.get(q.subject.value) ?? []), q]);
  const out = new Set<string>();
  for (const rule of rules.values()) {
    const all = (p: string) => rule.filter((q) => q.predicate.value === ACL + p).map((q) => q.object.value);
    const [here, inside] = [all("accessTo").length > 0, all("default").length > 0];
    if (!here && !inside) continue;
    const what = !isFolder(url) ? "this file" : here && inside ? "this folder and what is in it" : here ? "this folder" : "what is in this folder";
    const who = [
      ...all("agentClass").map((c) => (c === FOAF_AGENT ? "Anyone" : c === `${ACL}AuthenticatedAgent` ? "Anyone signed in" : c)),
      ...all("agent"),
      ...all("agentGroup").map((g) => `The group ${g}`),
    ];
    for (const w of who) for (const m of all("mode")) out.add(`${w} can ${MODES[localName(m)] ?? localName(m)} ${what}`);
  }
  return [...out].sort();
}

// ------------------------------------------------------------------ for display

export type Edit = { p: string; removed: Fact[]; added: Fact[] };

/** Statements by subject and property, so that a new value stands beside the old one. */
export function editsBySubject(d: { added: Fact[]; removed: Fact[] }): { subject: string; edits: Edit[] }[] {
  const out = new Map<string, Map<string, Edit>>();
  for (const side of ["removed", "added"] as const)
    for (const f of d[side]) {
      const edits = out.get(f.s) ?? new Map<string, Edit>();
      out.set(f.s, edits);
      const e = edits.get(f.p) ?? { p: f.p, removed: [], added: [] };
      edits.set(f.p, e);
      e[side].push(f);
    }
  return [...out].map(([subject, edits]) => ({ subject, edits: [...edits.values()] }));
}
