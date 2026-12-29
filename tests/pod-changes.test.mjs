import assert from "node:assert/strict";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const server = await createServer({
  configFile: false,
  logLevel: "silent",
  server: { middlewareMode: true },
  optimizeDeps: { noDiscovery: true, include: [] },
  resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
});
after(() => server.close());
const { compare, takeSnapshot, topFolders, rights, editsBySubject } = await server.ssrLoadModule("/src/lib/pod-changes.ts");

const ROOT = "https://pod.test/ada/";
/** A pod in memory that lists folders the way Community Solid Server does. */
function podOf(files) {
  const pod = { files: new Map(Object.entries(files)), dates: new Map(), closed: new Set(), reads: [], methods: new Set(), dated: true };
  let clock = 0;
  pod.put = (path, text, type = "text/turtle") => (pod.files.set(path, text), pod.dates.set(path, ++clock), pod.types.set(path, type));
  pod.types = new Map();
  for (const [p, t] of Object.entries(files)) pod.put(p, t, /\.(ttl|acl)$/.test(p) || !/\./.test(p) ? "text/turtle" : p.endsWith(".png") ? "image/png" : "text/plain");
  pod.fetch = async (url, init = {}) => {
    pod.methods.add(init.method ?? "GET");
    const path = String(url).slice(ROOT.length);
    pod.reads.push(path);
    if ([...pod.closed].some((c) => path.startsWith(c))) return new Response("", { status: 403 });
    const link = { link: `<${path.split("/").at(-1)}.acl>; rel="acl", <x>; rel="describedby"` };
    if (path !== "" && !path.endsWith("/"))
      return pod.files.has(path) ? new Response(pod.files.get(path), { headers: { "content-type": pod.types.get(path), ...link } }) : new Response("", { status: 404 });
    const inside = new Set([...pod.files.keys()].filter((f) => f.startsWith(path) && !f.endsWith(".acl")).map((f) => /^[^/]+\/?/.exec(f.slice(path.length))[0]));
    const ttl = [...inside].map((n) => {
      const full = path + n;
      const about = n.endsWith("/") || !pod.dated ? "" : `<${n}> <http://purl.org/dc/terms/modified> "t${pod.dates.get(full)}"; <http://www.w3.org/ns/posix/stat#size> ${pod.files.get(full).length}; a <http://www.w3.org/ns/iana/media-types/${pod.types.get(full)}#Resource>.`;
      return `<> <http://www.w3.org/ns/ldp#contains> <${n}>. ${about}`;
    });
    return new Response(ttl.join("\n"), { headers: { "content-type": "text/turtle", ...link } });
  };
  return pod;
}
const look = async (pod, before) => takeSnapshot(pod.fetch, ROOT, before?.folders ?? (await topFolders(pod.fetch, ROOT)), { before });
const kinds = (c) => c.files.map((f) => `${f.what} ${f.url.slice(ROOT.length)} ${f.detail.kind}`);

test("names created, changed and deleted files, with their values", async () => {
  const pod = podOf({
    "profile/card": '<#me> <http://xmlns.com/foaf/0.1/name> "Ada"; <http://ex.org/age> 36 .',
    "notes/a.txt": "one\ntwo\nthree",
    "notes/old.ttl": "<#x> <http://ex.org/p> 1 .",
    "notes/same.ttl": "<#x> <http://ex.org/p> 1 .",
    "pics/me.png": "PNG",
  });
  const before = await look(pod);
  pod.put("profile/card", '<#me> <http://xmlns.com/foaf/0.1/name> "Ada L."; <http://ex.org/age> 36 .');
  pod.put("notes/a.txt", "one\n2\nthree\nfour", "text/plain");
  pod.files.delete("notes/old.ttl");
  pod.put("notes/same.ttl", "  <#x>   <http://ex.org/p>   1 .");
  pod.put("pics/me.png", "PNG2", "image/png");
  pod.put("notes/new/deep.ttl", '<#n> <http://ex.org/p> "hi"@en .');
  pod.reads.length = 0;
  const c = compare(before, await look(pod, before));
  assert.deepEqual(kinds(c), [
    "changed notes/a.txt lines", "created notes/new/deep.ttl facts", "deleted notes/old.ttl facts",
    "changed notes/same.ttl same", "changed pics/me.png none", "changed profile/card facts",
  ]);
  const card = c.files.at(-1).detail;
  assert.deepEqual([card.removed.map((f) => f.o), card.added.map((f) => f.o)], [["Ada"], ["Ada L."]]);
  assert.deepEqual(editsBySubject(card).map((s) => [s.subject, s.edits.length]), [[`${ROOT}profile/card#me`, 1]]);
  assert.deepEqual([c.files[0].detail.removed, c.files[0].detail.added], [["two"], ["2", "four"]]);
  assert.deepEqual([...pod.methods], ["GET"], "only reads");
});

test("reads unchanged files once, and finds nothing when nothing happened", async () => {
  const pod = podOf({ "a/one.ttl": "<#x> <http://ex.org/p> [ <http://ex.org/q> 1 ] .", "a/two.ttl": "<#x> <http://ex.org/p> 2 ." });
  const before = await look(pod);
  pod.reads.length = 0;
  const c = compare(before, await look(pod, before));
  assert.deepEqual([c.files, c.sharing], [[], []]);
  assert.ok(!pod.reads.some((r) => r.endsWith(".ttl")));
});

test("blank nodes are compared by what they say", async () => {
  const pod = podOf({ "a/b.ttl": '<#x> <http://ex.org/p> [ <http://ex.org/q> 1 ], [ <http://ex.org/q> 2 ] .' });
  const before = await look(pod);
  pod.put("a/b.ttl", '<#x> <http://ex.org/p> [ <http://ex.org/q> 2 ], [ <http://ex.org/q> 1 ] .');
  assert.deepEqual(kinds(compare(before, await look(pod, before))), ["changed a/b.ttl same"]);
});

test("without dates the texts decide", async () => {
  const pod = podOf({ "a/one.ttl": "<#x> <http://ex.org/p> 1 .", "a/two.ttl": "<#x> <http://ex.org/p> 2 ." });
  pod.dated = false;
  const before = await look(pod);
  pod.put("a/one.ttl", "<#x> <http://ex.org/p> 3 .");
  assert.deepEqual(kinds(compare(before, await look(pod, before))), ["changed a/one.ttl facts"]);
});

test("a folder that cannot be read is reported, not taken for deleted", async () => {
  const pod = podOf({ "a/one.ttl": "<#x> <http://ex.org/p> 1 .", "b/two.ttl": "<#x> <http://ex.org/p> 2 ." });
  const before = await look(pod);
  pod.closed.add("b/");
  const c = compare(before, await look(pod, before));
  assert.deepEqual([c.files, c.unread], [[], [`${ROOT}b/`]]);
});

const acl = (extra) => `@prefix acl: <http://www.w3.org/ns/auth/acl#>. <#o> a acl:Authorization; acl:agent <https://pod.test/ada/profile/card#me>; acl:accessTo <./>; acl:default <./>; acl:mode acl:Read, acl:Write, acl:Control. ${extra}`;
const everyone = '<#p> a acl:Authorization; acl:agentClass <http://xmlns.com/foaf/0.1/Agent>; acl:accessTo <./>; acl:default <./>; acl:mode acl:Read.';

test("says when a folder becomes public, and when a new one comes with its own rules", async () => {
  const pod = podOf({ "a/.acl": acl(""), "a/one.ttl": "<#x> <http://ex.org/p> 1 ." });
  const before = await look(pod);
  pod.put("a/.acl", acl(everyone));
  pod.put("new/.acl", acl(everyone));
  pod.put("new/x.ttl", "<#x> <http://ex.org/p> 1 .");
  const c = compare(before, await takeSnapshot(pod.fetch, ROOT, [...before.folders, `${ROOT}new/`], { before }));
  assert.deepEqual(c.sharing[0], { url: `${ROOT}a/`, added: ["Anyone can read this folder and what is in it"], removed: [] });
  assert.equal(c.sharing[1].url, `${ROOT}new/`);
  assert.ok(c.sharing[1].added.includes("Anyone can read this folder and what is in it"));
});

test("folders left out are not read", async () => {
  const pod = podOf({ "a/one.ttl": "<#x> <http://ex.org/p> 1 .", "secret/two.ttl": "<#x> <http://ex.org/p> 2 ." });
  const snap = await takeSnapshot(pod.fetch, ROOT, [`${ROOT}a/`]);
  assert.deepEqual(Object.keys(snap.files), [`${ROOT}a/one.ttl`]);
  assert.ok(!pod.reads.some((r) => r.startsWith("secret/")));
});

test("can be cancelled", async () => {
  const pod = podOf({ "a/one.ttl": "<#x> <http://ex.org/p> 1 ." });
  const stop = new AbortController();
  stop.abort();
  await assert.rejects(takeSnapshot(pod.fetch, ROOT, [], { signal: stop.signal }));
});

test("rights in words", () => assert.deepEqual(rights("not turtle <", ROOT), []));
