import { localName } from "@/lib/vocab";
import { isRule, words, type AppActions, type Effect } from "./data";
import { shapeTree, type ShapesOf } from "./fields";
import { KNOWN, NAMED, type Known } from "./known";

// How an app finds data in a pod it has never seen. Read from the paths of its requests; which kinds of data
// it looks up in the type index isn't in the requests, so that comes from each app's source code (below).
export type Way = "index" | "profile" | "fixed" | "pick" | "inbox" | "shared" | "list";

const SDO = "http://schema.org/", VCARD = "http://www.w3.org/2006/vcard/ns#", LEPTUM = "https://mpeters.dev/ns/leptum#";
const LONG_CHAT = "http://www.w3.org/ns/pim/meeting#LongChat";

// solid:forClass of the entries each app registers or searches.
const REGISTERED: Record<string, string[]> = {
  // Leptum, lib/solidRdf/containers.ts and addressBooks.ts
  "https://solidproject.solidcommunity.net/catalog/data#Leptum_mt7hi4hy": [
    ...["Action", "CompleteAction", "Event", "Project", "ImageObject"].map((c) => SDO + c),
    "https://www.w3.org/ns/activitystreams#Note", "http://xmlns.com/foaf/0.1/Person", "http://www.w3.org/ns/oa#Annotation", VCARD + "AddressBook",
    ...["Routine", "Goal", "GoalType", "UserSettings"].map((c) => LEPTUM + c),
  ],
  // Solid Share: AddressBookEngine.kt, SolidTicketsDataModuleHelper.kt, SharingManagerHelper.kt in Android-Solid-Services
  "https://solidproject.solidcommunity.net/catalog/data#Solid_Share_muki1l80": [VCARD + "AddressBook", SDO + "Ticket", "https://solidshare.app/ns#Share"],
  // Tired Bike: community profile (public list), conversations (private list)
  "urn:uuid:ce64c3a2-6a49-5a4c-9966-ed63f56704b8": ["http://w3id.org/hospex/ns#PersonalHospexDocument", LONG_CHAT],
  // Proxion, web/typeindex.js
  "https://solidproject.solidcommunity.net/catalog/data#Proxion_msyx529p": [LONG_CHAT],
  "https://solidproject.solidcommunity.net/catalog/data#Solid_Memo_mxns97su": ["https://solid-memo.com/ns/vocab/v1.ttl#Instance"],
  // Prism, pod.cljs: finds everyone’s posts in their public type index, and registers its own
  "urn:uuid:de98b5c6-a136-5f66-bb2a-779501d8460b": ["https://www.w3.org/ns/activitystreams#Note"],
  // Media Kraken, Umai, SolidFocus: the shapes of their type index entries
  "urn:uuid:865a30b8-b57f-472d-b9cc-99f0a5c591e6": [SDO + "Movie", SDO + "WatchAction"],
  "urn:uuid:387508ca-7b30-4e1a-8aa3-32621b50096a": [SDO + "Recipe", SDO + "ItemList"],
  "urn:uuid:48f199c8-3ee1-4c77-9f8d-98215178c39e": [SDO + "Action", "http://www.w3.org/2002/12/cal/ical#Vtodo"],
};
// Proxion registers its chats, but keeps the rest in a folder of its own.
const ALSO_FIXED: Record<string, string[]> = { "https://solidproject.solidcommunity.net/catalog/data#Proxion_msyx529p": ["proxion/"] };
export const registered = (a: AppActions) => REGISTERED[a.app.id] ?? [];

export const effectsOf = (a: AppActions) => a.actions.flatMap((x) => x.does).filter((e) => !isRule(e));
const own = (e: Effect) => (e.at.startsWith("{pod}") ? e.at.slice(5) : undefined);
const folder = (path: string) => /^([^/{]+\/)/.exec(path)?.[1];
const unique = (list: (string | undefined)[]) => [...new Set(list.filter((x): x is string => !!x))];

export const foldersOf = (a: AppActions) => unique(effectsOf(a).map((e) => folder(own(e) ?? ""))).filter((f) => !/^(settings|inbox)\/$/.test(f));

/** The ways an app uses, each with a few words on what it is there. */
export function waysOf(a: AppActions): Map<Way, string[]> {
  const all = effectsOf(a), ways = new Map<Way, string[]>();
  const put = (way: Way, detail: string[], when = detail.length > 0) => when && ways.set(way, detail);
  const has = (re: RegExp) => all.some((e) => re.test(e.at));
  put("index", unique([has(/^\{pod\}.*private\w*Index/i) && has(/TypeIndex/i) ? "private list" : undefined, has(/publicTypeIndex|^\{pod\}\{typeIndex\}/) ? "public list" : undefined]), has(/TypeIndex/i));
  put("profile", unique([has(/preferences\}|settings\/preferences/) ? "preferences file" : undefined, has(/labelIndex/) ? "label index" : undefined]));
  // With a type index the folder in the paths is only where the app starts when nothing is registered yet.
  const folders = foldersOf(a);
  put("fixed", registered(a).length ? ALSO_FIXED[a.app.id] ?? [] : folders);
  put("pick", [], all.some((e) => /^\{(?!public|private|label|pref|profile)/.test(own(e) ?? "")));
  put("inbox", [], has(/^\{\w+\}inbox\//));
  put("shared", unique(all.map((e) => /(permissions-log|shared-with-me|shared-lists-with-me|received_shares)\.ttl$/.exec(e.at)?.[0])));
  put("list", unique(all.map((e) => /(public-index|contacts-index)\.ttl$|cookbook\/public$/.exec(e.at)?.[0])));
  return ways;
}

const TECHNICAL = /ldp#Container|terms#Type|auth\/acl#|solid\/acp#|\/crdt\/|PersonalProfileDocument|ConfigurationFile/;

// Kinds of data by what they are, not by one class: apps name the same thing differently (schema:Person,
// foaf:Person, vcard:Individual), and many files have no class at all (pictures, JSON, encrypted Turtle).
// `is`: classes; `at`: paths of requests whose class isn't known.
// `rest`: what an app needs to run, listed after the things people make.
// `parts`: classes inside such a thing, like the text of a comment. They are no kinds of their own.
type KindOf = { name: string; note: string; is?: RegExp; at?: RegExp; parts?: RegExp; rest?: true };
const KINDS: KindOf[] = [
  { name: "Tasks", note: "Things to do, and lists of them", is: /schema\.org\/Action$|ical#Vtodo$|lifecycle\/schema#Task$|ont\/TaskList$/, at: /todopod\/data\/(todo|done|\{list\})\.ttl$/ },
  { name: "People and contacts", note: "Address books, friends, people you mention", is: /schema\.org\/Person$|foaf\/0\.1\/Person$|ns#(Individual|AddressBook)$|pack-me-up\.app\/vocab#Person$/, at: /people\.ttl$|people\/\{person\}$|contacts\/friends\.ttl$|proxion\/friends\/.*\.json$|rolopod\/data\/(\{book\}|index)\.ttl$/ },
  { name: "Groups of people", note: "To share something with several people at once", is: /vcard\/ns#Group$/, at: /shared_groups\.json$|groups\.ttl$/ },
  { name: "Messages and chats", note: "Conversations with people or an AI", is: /meeting#LongChat$|schema\.org\/Message$|proxion\.dev\/vocab\/v1#Message$/, at: /\/chat\.ttl$|dm-inbox\/|ai_chat\.captured\/.*\.json$/ },
  { name: "Notes", note: "Short texts", is: /activitystreams#Note$/, at: /notepod\/data\/note-/ },
  { name: "Bookmarks and saved pages", note: "Links to keep", at: /public\/bookmarks\/|(memory\.saved|page\.visit)\/.*\.json$/ },
  { name: "Events and appointments", note: "Things with a date and time", is: /schema\.org\/Event$/, at: /solid-scheduler\/(bookings|calendar-events)\// },
  { name: "Places", note: "Points on a map", is: /schema\.org\/(GeoCoordinates|Place)$|wgs84_pos#Point$/ },
  { name: "Comments and highlights", note: "Remarks on something else", is: /ns\/oa#Annotation$|podsta\.app\/vocab#Comment$/, parts: /ns\/oa#(TextualBody|SpecificResource|FragmentSelector)$/, at: /highlight\.created\/.*\.json$/ },
  { name: "Photos and pictures", note: "Image files and their descriptions", is: /schema\.org\/ImageObject$/, at: /\{photo\}|\/photo\.|\{image\}|\{logo\}|\.png$|podsta\/covers\// },
  { name: "Health", note: "Weight, heart rate, blood pressure", is: /leptum#DailyHealthMetrics$/ },
  { name: "Files of any kind", note: "Whatever is in your folders", at: /^\{(pod|ownerPod)\}(drive\/|filepod\/data\/)?(\{(folder|container)\}\/)?\{(file|path|newFile)\}(\.enc\.ttl)?$/ },
  { name: "A profile of its own", rest: true, note: "Name and picture for this app, besides your WebID profile", is: /solid-resume-builder\.app\/vocab#Profile$|hospex\/ns#PersonalHospexDocument$/, at: /\/profile\/(display-name|avatar)\.ttl$|podsta\/profile\.ttl$|hospex\/tiredbike\/card$/ },
  { name: "Invitations and requests", rest: true, note: "Waiting for someone’s answer", is: /activitystreams#(Invite|Join|Offer|Follow|Accept)$|vocab#(Invite|ContactRequest)$/, at: /join-requests\/|invites\// },
  { name: "What is shared with you", rest: true, note: "Lists an app keeps, to find data in other pods", is: /solidshare\.app\/ns#Share$|vocab#Shared(WithMeList|ListsWithMe)$/, at: /permissions-log\.ttl$|received_shares\.ttl$|\/joined-rooms\.json$/ },
  { name: "Notifications", rest: true, note: "Short messages to other people who use the app" },
  { name: "Encryption keys", rest: true, note: "To lock files, or open what others locked for you", at: /(enc|ind|shared)-keys\.ttl$|public-key\.ttl$|vault\/\.(keystore|grants|delegation-keys)|x25519-pub\.json$|key-backup\.json$/ },
  { name: "Settings", rest: true, note: "How you set up the app", is: /#(UserSettings|Settings|Preferences)$/, at: /solid-scheduler\/availability\.ttl$|\/emailSettings-/ },
  { name: "Backups", rest: true, note: "Everything of an app in one file", at: /backup\.json$|\/backup-\{time\}\.json$/ },
];
const NOT_KEYS = /key-backup/;

export const knownFor = (slug: string | undefined, at: string): Known | undefined => KNOWN.find((k) => k.app === slug && k.at.test(at));
/** Does this request belong to the kind? By class, else by what we know about the file, else by its path. */
export function belongs(k: Pick<Kind, "name" | "is" | "at">, slug: string | undefined, at: string, classes: string[]): boolean {
  if (classes.some((c) => k.is?.test(c))) return true;
  const known = knownFor(slug, at);
  if (known) return (known.kind ?? known.own) === k.name;
  return !!k.at?.test(at) && !(k.name === "Backups" && NOT_KEYS.test(at));
}

export type Found = { place: string; way: "index" | "fixed"; formats: string[]; others: boolean };
export type Kind = { id: string; name: string; note: string; rest: boolean; is?: RegExp; at?: RegExp; parts?: RegExp; apps: Map<AppActions, Found> };
const idOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-");

/** Kinds of data that more than one app works with, whatever folder they are in and whatever class they have. */
export function sharedKinds(all: AppActions[], shapes: ShapesOf): Kind[] {
  const kinds = KINDS.map((k) => ({ id: idOf(k.name), name: k.name, note: k.note, rest: !!k.rest, is: k.is, at: k.at, parts: k.parts, apps: found(k, all, shapes) }));
  return kinds.filter((k) => k.apps.size > 1).sort((x, y) => Number(x.rest) - Number(y.rest) || y.apps.size - x.apps.size);
}

/** Where each app keeps a kind of data, and in which format. */
function found(k: Pick<Kind, "name" | "is" | "at">, all: AppActions[], shapes: ShapesOf): Kind["apps"] {
  const apps = new Map<AppActions, Found>();
  for (const a of all) {
    const reg = registered(a).filter((c) => k.is?.test(c)), formats = new Set<string>(reg);
    let place = "", index = reg.length > 0, mine = index, others = false, sure = false;
    for (const e of effectsOf(a)) {
      if (/TypeIndex/i.test(e.at)) continue;
      const classes = e.types.filter((t) => k.is?.test(t));
      if (!belongs(k, shapes.get(a.app.id)?.slug, e.at, e.types)) continue;
      classes.forEach((c) => formats.add(c));
      // Without a class of this kind: its other class, or what sort of file it is. A folder says nothing.
      if (!classes.length) {
        const other = e.types.find((t) => !TECHNICAL.test(t));
        if (other) formats.add(other);
        else if (!e.at.endsWith("/")) formats.add(fileSort(shapes.get(a.app.id), e.at));
      }
      const here = own(e)?.replace(/[^/]*$/, "");
      if (here === undefined) others = true;
      else {
        mine = true;
        // Best the folder of what is in the type index.
        if (!place || (!sure && classes.some((c) => reg.includes(c)))) (place = here), (sure = classes.some((c) => reg.includes(c)));
      }
      index ||= classes.some((c) => reg.includes(c));
    }
    if (formats.size || mine) {
      // One file of several without a class says little next to the others; the list of gaps on the page names it.
      if (formats.size > 1) formats.delete("unknown");
      const known = [...formats].filter((f) => f.includes(":"));
      apps.set(a, { place, way: index ? "index" : "fixed", formats: known.length ? known : [...formats], others: others && !mine });
    }
  }
  return apps;
}

/** What sort of file it is where no class is known. "Turtle": we have its fields, and there is no class among them. */
function fileSort(app: ReturnType<ShapesOf["get"]>, at: string): string {
  const known = knownFor(app?.slug, at), used = app?.uses.filter((u) => u.at === at && u.shape).map((u) => app.shapes[u.shape!]) ?? [];
  if (known?.how === "locked" || used.some((s) => s?.fields.some((f) => f.path.endsWith("/terms#encData")))) return "encrypted";
  if (known?.how === "json" || /\.json$/.test(at)) return "JSON";
  if (known?.how === "file") return "file";
  return used.length || known ? "Turtle" : /\.ttl$/.test(at) ? "unknown" : "file";
}

/** What only one app works with: every class of its files that is in none of the shared kinds, and files we know without a class. */
export function ownKinds(all: AppActions[], shared: Kind[], shapes: ShapesOf): { a: AppActions; kinds: Kind[] }[] {
  const names = new Set(shared.map((k) => k.name));
  const covered = (c: string) => KINDS.some((k) => names.has(k.name) && (k.is?.test(c) || k.parts?.test(c)));
  return all.flatMap((a) => {
    const slug = shapes.get(a.app.id)?.slug, effects = effectsOf(a).filter((e) => !/TypeIndex/i.test(e.at));
    const classes = unique([...effects.flatMap((e) => e.types), ...registered(a)]).filter((c) => !TECHNICAL.test(c) && !covered(c));
    const named = NAMED.filter((n) => n.app === slug && classes.some((c) => n.is.test(c)));
    const files = unique(effects.map((e) => knownFor(slug, e.at)?.own)).filter((name) => !classes.some((c) => words(localName(c)) === name));
    const kinds = [
      // Both http and https, because the actions say http throughout.
      ...named.map((n) => ({ name: n.own, is: n.is })),
      ...classes.filter((c) => !named.some((n) => n.is.test(c))).map((c) => ({ name: words(localName(c)), is: new RegExp(`^${c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/^https?/, "https?")}$`) })),
      ...files.map((name) => ({ name, is: undefined })),
    ].map((k) => ({ ...k, id: `${slug ?? idOf(a.app.name)}.${idOf(k.name)}`, note: [...KNOWN, ...NAMED].find((x) => x.app === slug && x.own === k.name)?.note ?? "", rest: false, apps: found(k, [a], shapes) }));
    return kinds.length ? [{ a, kinds }] : [];
  });
}

/** The WebID profile: a place every app can meet, and the one file with fields that most apps read. */
export const profileKind = (all: AppActions[], shapes: ShapesOf): Kind => {
  const k = { id: "webid-profile", name: "Profile", note: "Name, picture, links to your storage", rest: true, at: /^\{webid\}/ };
  return { ...k, apps: found(k, all, shapes) };
};

// Folders, access rules, WebID profiles, type indexes and preferences aren't data of an app.
const NOT_DATA = /\/$|TypeIndex|^\{(owner|person)Pod\}profile\/card$|^\{(webid|theirWebid|personWebid|pod)\}$|\{(profileDetails|labelIndex|subfolder)\}$|preferences|\.meta$|client-profile|^\{pod\}encryption$/i;
const ANY_FILE = KINDS.find((k) => k.name === "Files of any kind")!;
export type Missing = { a: AppActions; kind: string[]; fields: string[] };
/** How complete this is: files whose kind of data we don't know, and files whose kind we know, but not what is in them. */
export function completeness(all: AppActions[], shapes: ShapesOf): { files: number; missing: Missing[] } {
  let files = 0;
  const missing = all.flatMap((a) => {
    const app = shapes.get(a.app.id), data = new Map<string, Effect[]>();
    for (const e of effectsOf(a)) if (!NOT_DATA.test(e.at)) data.set(e.at, [...(data.get(e.at) ?? []), e]);
    // Only deleted, with everything else in the folder: it was counted where it is written.
    for (const [at, list] of data) if (list.every((e) => e.method === "DELETE")) data.delete(at);
    files += data.size;
    const row: Missing = { a, kind: [], fields: [] };
    for (const [at, list] of data) {
      const known = knownFor(app?.slug, at);
      if (!known && list.every((e) => !e.types.length) && !KINDS.some((k) => belongs(k, app?.slug, at, []))) row.kind.push(at);
      else {
        const used = app?.uses.filter((u) => u.at === at).flatMap((u) => shapeTree(app, u.shape)).map((id) => app!.shapes[id]) ?? [];
        const open = used.some((s) => s.fields.length && !s.fields.some((f) => f.path.endsWith("/terms#encData")));
        // A file of any kind has no fields to know.
        if (!open && !known?.fields && fileSort(app, at) !== "file" && !belongs(ANY_FILE, app?.slug, at, [])) row.fields.push(at);
      }
    }
    return row.kind.length || row.fields.length ? [row] : [];
  });
  return { files, missing };
}
