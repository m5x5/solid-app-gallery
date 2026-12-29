// Private notes, bookmarks and read markers in the admin pod: only the owner may
// open them. The site sets this itself when it saves something; this is for what
// was saved before.
//
//   node scripts/lock-private.mjs          # who can open what (changes nothing)
//   node scripts/lock-private.mjs --yes    # lock what is open, then check from outside
//
// Only access rules are written, never the notes themselves.
import { parseArgs } from "node:util";
import { Parser, Store } from "n3";

const { values } = parseArgs({ options: { env: { type: "string" }, yes: { type: "boolean" } } });
if (values.env) process.loadEnvFile(values.env);
const { ADMIN_POD, OWNER, signIn } = await import("./lib-admin.mjs");

const ROOT = `${ADMIN_POD}solid-gallery/`;
const short = (url) => url.slice(ROOT.length);
const rules = (url) => `@prefix acl: <http://www.w3.org/ns/auth/acl#>.
<#owner> a acl:Authorization; acl:agent <${OWNER}>;
  acl:accessTo <${url}>;${url.endsWith("/") ? ` acl:default <${url}>;` : ""} acl:mode acl:Read, acl:Write, acl:Control.
`;
const isOpen = async (url) => (await fetch(url, { cache: "no-store" })).ok;

async function inside(authFetch, folder) {
  const res = await authFetch(folder, { headers: { accept: "text/turtle" } });
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`${folder}: HTTP ${res.status}`);
  const found = new Store(new Parser({ baseIRI: folder }).parse(await res.text())).getObjects(folder, "http://www.w3.org/ns/ldp#contains", null).map((o) => o.value);
  const deeper = await Promise.all(found.filter((u) => u.endsWith("/")).map((u) => inside(authFetch, u)));
  return [folder, ...found.filter((u) => !u.endsWith("/")), ...deeper.flat()];
}

const { authFetch, signOut } = await signIn("lock-private");
try {
  const files = [`${ROOT}bookmarks.json`, `${ROOT}inbox-seen.json`];
  const there = (await Promise.all(files.map(async (u) => ((await authFetch(u, { method: "HEAD" })).ok ? [u] : [])))).flat();
  const all = [...(await inside(authFetch, `${ROOT}private-comments/`)), ...there];
  const openNow = async () => (await Promise.all(all.map(async (u) => ((await isOpen(u)) ? [u] : [])))).flat();
  let open = await openNow();
  console.log(open.length ? `Anyone can open ${open.length} of ${all.length}:\n${open.map((u) => `  ${short(u)}`).join("\n")}` : `Nobody else can open any of the ${all.length}.`);
  if (open.length && values.yes) {
    // Folders first: most of what is in them follows their rules.
    for (const url of all) {
      if (!(await isOpen(url))) continue;
      const res = await authFetch(`${url}.acl`, { method: "PUT", headers: { "content-type": "text/turtle" }, body: rules(url) });
      if (!res.ok) throw new Error(`access rules of ${short(url)}: HTTP ${res.status}`);
    }
    open = await openNow();
    const lost = (await Promise.all(all.map(async (u) => ((await authFetch(u, { method: "HEAD" })).ok ? [] : [u])))).flat();
    if (open.length || lost.length) throw new Error(`not right yet. Still open: ${open.map(short).join(", ") || "none"}. No longer readable for you: ${lost.map(short).join(", ") || "none"}`);
    console.log("\nLocked. Checked from outside: none of them opens without your login, and all of them still open with it.");
  } else if (open.length) console.log("\nNothing was changed. To lock them: node scripts/lock-private.mjs --yes");
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await signOut();
}
