import { useEffect, useState } from "react";
import { curie, localName } from "@/lib/vocab";
import { words, type AppActions } from "./data";
import { CHECKED, type Checked, type How } from "./known";
import { belongs, effectsOf, knownFor, type Kind } from "./lookup";

// Do apps that work with the same kind of data also store the same fields? Read from the shapes behind their requests
// (public/journey-shapes.json, made by scripts/journey-shapes.mjs) and, for formats without a vocabulary, from known.ts.
type ShapeField = { path: string; type?: string; node?: string; always?: true; many?: true; note?: string };
type Shape = { classes: string[]; fields: ShapeField[] };
export type AppShapes = { app: string; slug: string; shapes: Record<string, Shape>; uses: { method: string; at: string; shape?: string; requests: number; source?: string }[] };
export type ShapesOf = Map<string, AppShapes>;

let file: Promise<ShapesOf> | undefined;
export function useJourneyShapes(): ShapesOf | undefined {
  const [all, setAll] = useState<ShapesOf>();
  useEffect(() => {
    file ??= fetch("/journey-shapes.json")
      .then((r) => r.json())
      .then((list: AppShapes[]) => new Map(list.map((a) => [a.app, a])));
    file.then(setAll, () => setAll(new Map()));
  }, []);
  return all;
}

// Plain words for fields. Addresses in one line mean the same thing, but a program sees different fields:
// schema:name and dct:title are listed as "stored differently", never as a match. Everything else keeps its own name.
const S = "schema.org/", DCT = "purl.org/dc/terms/", DC = "purl.org/dc/elements/1.1/", FOAF = "xmlns.com/foaf/0.1/", V = "www.w3.org/2006/vcard/ns#";
const AS = "www.w3.org/ns/activitystreams#", ICAL = "www.w3.org/2002/12/cal/ical#", RDFS = "www.w3.org/2000/01/rdf-schema#", GEO = "www.w3.org/2003/01/geo/wgs84_pos#";
const SIOC = "rdfs.org/sioc/ns#", CRDT = "vocab.noeldemartin.com/crdt/", FLOW = "www.w3.org/2005/01/wf/flow#", AU = "solidcommunity.au/predicates/", OA = "www.w3.org/ns/oa#", RDF = "www.w3.org/1999/02/22-rdf-syntax-ns#";
const WORDS: Record<string, string[]> = {
  "Name or title": [S + "name", DCT + "title", DC + "title", FOAF + "name", V + "fn", AS + "name", RDFS + "label", ICAL + "summary", "www.w3.org/2004/02/skos/core#prefLabel", "example.org#name"],
  Description: [S + "description", DCT + "description", RDFS + "comment", "example.org#description"],
  Text: [S + "text", S + "articleBody", AS + "content", SIOC + "content", RDF + "value"],
  Created: [S + "dateCreated", DCT + "created", DC + "created", AS + "published", CRDT + "createdAt"],
  Changed: [S + "dateModified", DCT + "modified", AS + "updated", CRDT + "updatedAt", "example.org#modified"],
  Category: ["example.org#subType"],
  Keywords: ["example.org#technicalKeyword"],
  Status: [S + "actionStatus"],
  Priority: [ICAL + "priority"],
  Due: [ICAL + "due"],
  "Done on": [ICAL + "completed", "mpeters.dev/ns/leptum#completedAt"],
  Start: [S + "startDate", S + "startTime", ICAL + "dtstart"],
  End: [S + "endDate", S + "endTime"],
  Picture: [S + "image", V + "hasPhoto", FOAF + "img", FOAF + "depiction"],
  Birthday: [V + "bday", S + "birthDate"],
  "Web address": [S + "url", AS + "url", V + "url"],
  Email: [V + "hasEmail", FOAF + "mbox", S + "email"],
  Phone: [V + "hasTelephone", S + "telephone"],
  "Postal address": [V + "hasAddress", S + "address"],
  "First name": [V + "given-name", FOAF + "givenName", S + "givenName"],
  "Last name": [V + "family-name", FOAF + "familyName", S + "familyName"],
  Organisation: [V + "organization-name"],
  Role: [V + "role", S + "jobTitle"],
  Note: [V + "note"],
  "People in it": [V + "hasMember"],
  "People they know": [FOAF + "knows"],
  "Written by": [S + "author", AS + "attributedTo", FOAF + "maker", DC + "author", DCT + "creator"],
  "From": [AS + "actor"],
  "To": [AS + "target", S + "recipient"],
  "What it is about": [AS + "object", S + "about", "www.w3.org/ns/oa#hasTarget"],
  Content: [OA + "hasBody"],
  Reason: [OA + "motivatedBy"],
  "Page or picture": [OA + "hasSource"],
  "Seen in": [OA + "hasScope"],
  "Which part": [OA + "hasSelector"],
  "Who can see it": [S + "audience"],
  Messages: [FLOW + "message"],
  Tags: [S + "keywords", AS + "tag"],
  Latitude: [S + "latitude", GEO + "lat"],
  Longitude: [S + "longitude", GEO + "long"],
  "Sign-in provider": ["www.w3.org/ns/solid/terms#oidcIssuer"],
  "Public key": [AU + "terms#pubKey"],
  "Private key": [AU + "terms#prvKey"],
  "Session key": [AU + "terms#sessionKey"],
  "Shared key": [AU + "data#sharedKey"],
  "Start value (IV)": [AU + "terms#iv"],
  Color: [S + "color"],
  Storage: ["www.w3.org/ns/pim/space#storage"],
  Weight: ["mpeters.dev/ns/leptum#weightKg"],
  "Heart rate": ["mpeters.dev/ns/leptum#heartRateAvg"],
  "Shared log": [AU + "data#log"],
};
const wordOf = new Map(Object.entries(WORDS).flatMap(([word, list]) => list.map((iri) => [iri, word])));
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
const word = (path: string) => wordOf.get(path.replace(/^https?:\/\//, "")) ?? sentence(words(localName(path)).replace(/[-_]/g, " "));
// Nearly every file has these, so they don't make two files alike.
const GENERIC = new Set(["Created", "Changed", "Type"]);

const TYPES: Record<string, string> = { string: "text", dateTime: "date and time", date: "date", IRI: "link", boolean: "yes or no", decimal: "number", integer: "number", float: "number", double: "number", langString: "text" };
const NESTED = "several fields";
export const typeWord = (t: string) => (t === `IRI ${NESTED}` ? `link, or ${NESTED}` : TYPES[t] ?? t);

export type Field = { word: string; path: string; type: string; read: boolean; write: boolean; always: boolean; note?: string; uses: Use[] };
/** A request the field's file is in. The journeys say which file and shape, not which field a step looks at. */
type Use = AppShapes["uses"][number];
/** `none`: a request file without its fields; `rdf`: other apps can look at the fields; the rest as in known.ts. */
/** `partly`: some of these files are encrypted all the same. */
export type Fields = { how: How | "none"; partly?: true; note?: string; fields: Field[]; sources: string[] };

/** The fields one app reads and writes for a kind of data. */
export function fieldsOf(kind: Kind, a: AppActions, all: ShapesOf): Fields {
  const app = all.get(a.app.id), out = new Map<string, Field>(), sources = new Set<string>();
  let how: Fields["how"] = "none", note: string | undefined, closedToo = false;
  if (!app) return { how, fields: [], sources: [] };
  const put = (f: Omit<Field, "read" | "write" | "uses">, read: boolean, use: Use) => {
    // One address can mean two things: the text of a comment, and the area it marks.
    const key = `${f.path} ${f.word}`, had = out.get(key) ?? { ...f, always: false, read: false, write: false, uses: [] };
    // A link in one file, more fields in another: a comment’s target is a picture, a mark’s target a part of one.
    const type = had.type !== f.type && [had.type, f.type].includes(NESTED) ? `IRI ${NESTED}` : had.type;
    out.set(key, { ...had, type, uses: had.uses.includes(use) ? had.uses : [...had.uses, use], read: had.read || read, write: had.write || !read, always: had.always || f.always });
  };
  /** A shape's fields; what is nested in it without a class of its own, or as a part of this kind, belongs to it. */
  const take = (id: string, read: boolean, use: Use, seen = new Set<string>()) => {
    if (seen.has(id)) return;
    seen.add(id);
    for (const f of app.shapes[id]?.fields ?? []) {
      const nested = f.node ? app.shapes[f.node] : undefined, within = nested && (!nested.classes.length || nested.classes.some((c) => kind.parts?.test(c)));
      const area = f.path.endsWith("#value") && app.shapes[id].classes.some((c) => c.endsWith("#FragmentSelector"));
      put({ word: area ? "Area" : knownFor(app.slug, use.at)?.words?.[f.path] ?? word(f.path), path: f.path, type: nested ? (!within ? words(localName(nested.classes[0])) : NESTED) : f.type ?? "IRI", always: !!f.always, note: f.note }, read, use);
      if (within) take(f.node!, read, use, seen);
    }
  };
  for (const u of app.uses) {
    if (/\.ac[lr]$|TypeIndex/i.test(u.at) || u.method === "DELETE") continue;
    const tree = shapeTree(app, u.shape), classes = tree.flatMap((id) => app.shapes[id].classes);
    if (!belongs(kind, app.slug, u.at, classes)) continue;
    const read = u.method === "GET" || u.method === "HEAD";
    const mine: string[] = tree.filter((id) => app.shapes[id].classes.some((c) => kind.is?.test(c)));
    const known = knownFor(app.slug, u.at), root = u.shape ? app.shapes[u.shape] : undefined;
    const locked = root?.fields.some((f) => f.path.endsWith("/terms#encData"));
    // The outside of an encrypted file says nothing about what is in it.
    const closed = locked || known?.how === "locked" || known?.how === "json";
    closedToo ||= !!locked;
    if (closed || (known && !mine.length)) {
      if (how === "none" || (locked && how === "file")) (how = locked ? "locked" : known!.how), (note = known?.note);
      // Some journeys describe what is inside the encryption.
      if (!known) mine.forEach((id) => take(id, read, u));
      if (known) sources.add(known.source);
      for (const [name, [w, type]] of Object.entries(known?.fields ?? {})) put({ word: w, path: name, type, always: false }, read, u);
      if (closed || known?.how !== "rdf") continue;
    }
    const from: string[] = mine.length ? mine : root && !root.classes.some((c) => /ldp#Container/.test(c)) ? [u.shape!] : [];
    if (from.length) (how = "rdf"), from.forEach((id) => take(id, read, u)), u.source && sources.add(u.source);
    else if (how === "none" && !/\/$|^\{webid\}/.test(u.at) && !/\.(ttl|jsonld)$/.test(u.at)) how = /\.json$/.test(u.at) ? "json" : "file";
  }
  // Fields that apply to an app's other format only (JSON names have no address) would look like a match.
  const fields = [...out.values()].filter((f) => how !== "rdf" || f.path.includes("://")); // e.g. Proxion: chats as Turtle, rooms as JSON
  if (how === "rdf" && !fields.length) how = "none";
  return { how, note, fields, sources: [...sources], ...(how === "rdf" && closedToo && { partly: true as const }) };
}
export function shapeTree(app: AppShapes, id: string | undefined, seen = new Set<string>()): string[] {
  if (!id || seen.has(id) || !app.shapes[id]) return [];
  seen.add(id);
  app.shapes[id].fields.forEach((f) => shapeTree(app, f.node, seen));
  return [...seen];
}

export type Column = { apps: AppActions[]; data: Fields };
export type Line = { word: string; match: "same" | "similar" | "one"; path?: string; cells: (Field[] | undefined)[] };
export type Verdict = { answer: "yes" | "partly" | "no" | "same" | "unknown"; text: string; apps: string[]; sources?: string[] };
export type Comparison = { columns: Column[]; lines: Line[]; verdicts: Verdict[]; sharing: number };

const list = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);
const isRdf = (c: Column) => c.data.how === "rdf";

/** All apps of a kind side by side: which fields are the same, which only mean the same, and who can read whom. */
export function compare(kind: Kind, all: ShapesOf, first?: AppActions): Comparison {
  // Apps with exactly the same fields share a column.
  const columns: Column[] = [];
  for (const a of kind.apps.keys()) {
    const data = fieldsOf(kind, a, all);
    const key = (d: Fields) => d.how + !!d.partly + (d.note ?? "") + d.fields.map((f) => `${f.path} ${f.type} ${f.read}${f.write}${f.always}`).sort().join();
    const twin = a !== first && columns.find((c) => c.apps[0] !== first && key(c.data) === key(data));
    if (twin) twin.apps.push(a);
    else columns.push({ apps: [a], data });
  }
  const lineOf = (w: string): Line => {
    const cells = columns.map((c) => c.data.fields.filter((f) => f.word === w)).map((f) => (f.length ? f : undefined));
    const users = new Map<string, number>();
    columns.forEach((c, i) => isRdf(c) && cells[i]?.forEach((f) => users.set(f.path, (users.get(f.path) ?? 0) + c.apps.length)));
    const [path, n] = [...users].sort((x, y) => y[1] - x[1])[0] ?? [];
    const apps = columns.reduce((sum, c, i) => sum + (cells[i] ? c.apps.length : 0), 0);
    return { word: w, match: n! > 1 ? "same" : apps > 1 ? "similar" : "one", path: n! > 1 ? path : undefined, cells };
  };
  const order = { same: 0, similar: 1, one: 2 };
  const count = (l: Line) => l.cells.reduce((n, c, i) => n + (c ? columns[i].apps.length : 0), 0);
  const lines = [...new Set(columns.flatMap((c) => c.data.fields.map((f) => f.word)))]
    .map(lineOf)
    .sort((x, y) => order[x.match] - order[y.match] || Number(GENERIC.has(x.word)) - Number(GENERIC.has(y.word)) || count(y) - count(x));
  // The app of the page first, then those with most in common.
  const alike = (c: Column) => lines.filter((l) => l.match === "same" && l.cells[columns.indexOf(c)]?.some((f) => f.path === l.path)).length;
  const sorted = [...columns].sort((x, y) => Number(y.apps[0] === first) - Number(x.apps[0] === first) || Number(isRdf(y)) - Number(isRdf(x)) || alike(y) - alike(x) || y.data.fields.length - x.data.fields.length);
  const at = sorted.map((c) => columns.indexOf(c));
  const sharing = columns.filter((c, i) => isRdf(c) && lines.some((l) => !GENERIC.has(l.word) && l.match === "same" && l.cells[i]?.some((f) => partners(l, f.path, columns) > 1))).reduce((n, c) => n + c.apps.length, 0);
  return { columns: sorted, lines: lines.map((l) => ({ ...l, cells: at.map((i) => l.cells[i]) })), verdicts: verdicts(kind, columns, lines, all, first), sharing };
}
type Shared = { users: AppActions[]; words: string[]; path: Map<string, string> };
const partners = (l: Line, path: string, columns: Column[]) => l.cells.reduce((n, c, i) => n + (isRdf(columns[i]) && c?.some((f) => f.path === path) ? columns[i].apps.length : 0), 0);

function verdicts(kind: Kind, columns: Column[], lines: Line[], all: ShapesOf, first?: AppActions): Verdict[] {
  const apps = [...kind.apps.keys()], bySlug = new Map(apps.map((a) => [all.get(a.app.id)?.slug, a]));
  const name = (a: AppActions) => a.app.name;
  // 1. What was checked in the code of both apps.
  const rank: Record<Checked["answer"], number> = { yes: 0, partly: 1, no: 2 };
  const checked = CHECKED.filter((c) => c.kind === kind.name && bySlug.has(c.reader) && bySlug.has(c.of)).sort((x, y) => rank[x.answer] - rank[y.answer]);
  const out: Verdict[] = checked.map((c) => ({
    answer: c.answer,
    text: c.text.replace(/\{([\w-]+)\}/g, (_, slug) => name(bySlug.get(slug)!)),
    apps: [c.reader, c.of].map((s) => bySlug.get(s)!.app.id),
    sources: c.sources,
  }));
  const pairs = new Set(checked.map((c) => [c.reader, c.of].map((s) => bySlug.get(s)!.app.id).sort().join()));
  // 2. The same fields in the files. Whether an app would take them, only its code can tell, so this doesn't say "can read".
  const groups = new Map<string, Shared>();
  for (const l of lines) {
    if (GENERIC.has(l.word)) continue;
    for (const path of new Set(l.cells.flatMap((c, i) => (isRdf(columns[i]) ? c?.map((f) => f.path) ?? [] : [])))) {
      const users = columns.flatMap((c, i) => (isRdf(c) && l.cells[i]?.some((f) => f.path === path) ? c.apps : []));
      if (users.length < 2) continue;
      const key = users.map((a) => a.app.id).sort().join(), group: Shared = groups.get(key) ?? { users, words: [], path: new Map() };
      if (!group.words.includes(l.word)) (group.words.push(l.word), group.path.set(l.word, curie(path)));
      groups.set(key, group);
    }
  }
  const same = [...groups].filter(([key]) => !pairs.has(key)).map(([, g]) => g).sort((x, y) => y.users.length * y.words.length - x.users.length * x.words.length);
  const mine = same.filter((g) => !first || g.users.includes(first));
  const said = new Set<string>();
  for (const g of mine.slice(0, 3)) {
    // The same word again, for other apps: this time with the address, to tell the two apart.
    const words = g.words.map((w) => (said.has(w) ? `“${w}” (${g.path.get(w)})` : `“${w}”`));
    g.words.forEach((w) => said.add(w));
    const who = g.users.length > 6 ? `${first ? `${name(first)} and ${g.users.length - 1} others` : g.users.length === apps.length ? `All ${apps.length} apps` : `${g.users.length} of the ${apps.length} apps`}` : list(g.users.map(name));
    out.push({ answer: "same", apps: g.users.map((a) => a.app.id), text: `${who} store ${words.length > 6 ? `${words.length} fields` : list(words)} the same way.` });
  }
  // 3. The same idea under other names, or nothing in common.
  const linked = new Set([...same.flatMap((g) => g.users.map((a) => a.app.id)), ...checked.flatMap((c) => [bySlug.get(c.reader)!.app.id, bySlug.get(c.of)!.app.id])]);
  const alone = columns.filter((c) => isRdf(c) && c.apps.length === 1 && !linked.has(c.apps[0].app.id));
  if (apps.length > 1)
    for (const c of alone) {
      const i = columns.indexOf(c), alike = lines.filter((l) => !GENERIC.has(l.word) && l.cells[i] && l.cells.some((x, j) => x && j !== i && isRdf(columns[j]))).map((l) => l.word);
      const id = c.apps[0].app.id;
      if (alike.length) out.push({ answer: "no", apps: [id], text: `${name(c.apps[0])} and the others can’t read each other yet: it stores ${list(alike.slice(0, 5).map((w) => `“${w}”`))} too, but in a different vocabulary.` });
      else if (columns.some((x) => x !== c && isRdf(x))) out.push({ answer: "no", apps: [id], text: `${name(c.apps[0])} has no field in common with the others.` });
    }
  if (apps.length > 1 && alone.length === 1 && columns.filter(isRdf).length === 1) out.push({ answer: "no", apps: [alone[0].apps[0].app.id], text: `Only ${name(alone[0].apps[0])} stores this in a vocabulary that others could read.` });
  // 4. What can't be compared.
  const of = (how: Fields["how"]) => columns.filter((c) => c.data.how === how).flatMap((c) => c.apps);
  const say = (how: Fields["how"], answer: Verdict["answer"], text: (names: string, one: boolean) => string) => of(how).length && out.push({ answer, apps: of(how).map((a) => a.app.id), text: text(list(of(how).map(name)), of(how).length === 1) });
  const partly = columns.filter((c) => c.data.partly).flatMap((c) => c.apps);
  if (partly.length) out.push({ answer: "no", apps: partly.map((a) => a.app.id), text: `${list(partly.map(name))} also ${partly.length === 1 ? "writes" : "write"} these files encrypted. Then other apps can’t read them, even with the same fields.` });
  say("locked", "no", (n, one) => `${n} ${one ? "encrypts" : "encrypt"} this, so other apps can’t read it.`);
  say("json", "no", (n, one) => `${n} ${one ? "stores" : "store"} JSON in a format of ${one ? "its" : "their"} own, so other apps can’t read it as it is.`);
  say("file", "no", (n, one) => `${n} ${one ? "stores" : "store"} plain files here. They have no fields to compare.`);
  say("none", "unknown", (n) => `${n}: fields unknown.`);
  return first ? out.filter((v) => v.apps.includes(first.app.id)) : out;
}

// A title and some dates are in many things; they count half when looking for something alike.
const COMMON = new Set(["Name or title", "Description", "Start", "End"]);
/** The kind of another app with most fields in common, for something only one app has, or nothing if no other is close. */
export function closest(kind: Kind, a: AppActions, others: { kind: Kind; app: AppActions }[], all: ShapesOf): { app: AppActions; kind: Kind; words: string[] } | undefined {
  const mine = fieldsOf(kind, a, all);
  if (mine.how !== "rdf") return;
  const paths = new Map(mine.fields.filter((f) => !GENERIC.has(f.word)).map((f) => [f.path, f.word]));
  return others
    .filter((o) => o.app !== a)
    .map((o) => ({ ...o, theirs: fieldsOf(o.kind, o.app, all) }))
    .map(({ app, kind, theirs }) => ({ app, kind, words: theirs.how === "rdf" ? [...new Set(theirs.fields.flatMap((f) => paths.get(f.path) ?? []))] : [] }))
    .map((x) => ({ ...x, near: x.words.reduce((n, w) => n + (COMMON.has(w) ? 1 : 2), 0) }))
    .filter((x) => x.near > 2 && x.words.length > 1)
    .sort((x, y) => y.near - x.near)[0];
}

/** The steps of the user journey in which an app uses this kind of data. */
export function stepsOf(kind: Kind, a: AppActions, all: ShapesOf): { step: string; label: string }[] {
  const slug = all.get(a.app.id)?.slug, seen = new Map<string, string>(), mine = new Set(effectsOf(a));
  for (const x of a.actions) if (!seen.has(x.step) && x.does.some((e) => mine.has(e) && !/TypeIndex/i.test(e.at) && belongs(kind, slug, e.at, e.types))) seen.set(x.step, x.label);
  return [...seen].map(([step, label]) => ({ step, label }));
}
const plain = (c: string) => c.replace("https://schema.org/", "http://schema.org/");
const known = new WeakMap<AppShapes, Map<Use, string>>();
function classesOf(app: AppShapes) {
  let all = known.get(app);
  if (!all) known.set(app, (all = new Map(app.uses.map((u) => [u, [...new Set(shapeTree(app, u.shape).flatMap((id) => app.shapes[id].classes.map(plain)))].sort().join()]))));
  return all;
}
export type FieldStep = { step: string; label: string; picture?: string; does: { method: string; at: string; maybe: boolean }[] };
/** The steps that read or write the file a field is in. `maybe`: the same file also holds something else, and the journey doesn't say which of the two it is. */
export function stepsOfField(field: Field, a: AppActions, all: ShapesOf): FieldStep[] {
  const app = all.get(a.app.id);
  if (!app) return [];
  const classes = classesOf(app);
  const out = new Map<string, FieldStep>();
  for (const x of a.actions)
    for (const e of x.does) {
      const types = [...new Set(e.types.map(plain))].sort().join(), could = app.uses.filter((u) => u.method === e.method && u.at === e.at && classes.get(u) === types);
      if (!could.some((u) => field.uses.includes(u))) continue;
      const key = `${x.step} ${x.label}`, had = out.get(key) ?? { step: x.step, label: x.label, picture: x.picture && new URL(x.picture, a.pictures).href, does: [] };
      had.does.push({ method: e.method, at: e.at, maybe: !could.every((u) => field.uses.includes(u)) });
      out.set(key, had);
    }
  return [...out.values()];
}
export const address = (path: string) => (path.includes("://") ? curie(path) : path);
