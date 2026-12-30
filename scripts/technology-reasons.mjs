// Why an app took up or dropped a library for Solid: checks scripts/technology-reasons.source.json, which is edited by
// hand, against public/technology-history.json and writes public/technology-reasons.json for the page.
//
//   node scripts/technology-reasons.mjs            check and write
//   node scripts/technology-reasons.mjs --links    also open every link once
//
// Kinds, never to be mixed:
//   said     the maker, or who made the change, gives the reason or says what it is for (person needed)
//   shown    the change itself shows it, nobody says it
//   context  true of the library, not given as this app's reason
//   saw it   a fact from the time before or after, not a reason
// Without any of these a change gets no entry.
import { readFileSync, writeFileSync } from "node:fs";

const path = (p) => new URL(`../${p}`, import.meta.url);
const json = (p) => JSON.parse(readFileSync(path(p), "utf8"));
const entries = json("scripts/technology-reasons.source.json");
const history = json("public/technology-history.json");
const SOLID = new RegExp(readFileSync(path("src/lib/technology.ts"), "utf8").match(/SOLID\s*=\s*\/(.+)\/i;/)[1], "i");
const KINDS = ["said", "shown", "context", "saw it"];
const SOURCES = ["commit", "pull request", "merge request", "issue", "comment", "changelog", "decision record", "design notes", "work log", "forum", "Matrix chat", "talk"];

// Every change of a library: "repo sha library" → whether it came after the app's first day.
const changes = new Map();
for (const app of Object.values(history.apps))
  for (const [lib, turns] of Object.entries(app.libs))
    for (const i of turns) {
      const [sha, day] = app.commits[i < 0 ? ~i : i];
      changes.set(`${app.repo} ${sha} ${lib}`, day > app.start);
    }

const problems = [];
const seen = new Map();
for (const e of entries) {
  const at = `${e.repo} ${e.commit}`;
  const bad = (what) => problems.push(`${at}: ${what}`);
  if (!e.libraries?.length) bad("names no library");
  for (const lib of e.libraries ?? []) {
    const id = `${at} ${lib}`;
    if (!changes.has(id)) bad(`${lib} did not change in this commit`);
    if (seen.has(id)) bad(`${lib} has two reasons`);
    seen.set(id, e.kind);
  }
  if (!KINDS.includes(e.kind)) bad(`unknown kind ${e.kind}`);
  if (e.kind === "said" && !e.person) bad("somebody said it, but nobody is named");
  if (e.kind === "shown" && e.person) bad("shown by the change, so nobody is named");
  if (!e.sentence?.endsWith(".") || e.sentence.split(/\s+/).length > 28) bad("the sentence is too long or has no end");
  if (!SOURCES.includes(e.source?.type)) bad(`unknown source ${e.source?.type}`);
  if (e.source?.type === "Matrix chat" && !e.source.room) bad("the chat needs its room");
  if (!/^\d{4}-\d\d-\d\d$/.test(e.source?.date) || e.source.date > new Date().toISOString().slice(0, 10)) bad(`wrong date ${e.source?.date}`);
  const { protocol, hostname } = new URL(e.source.url);
  if (protocol !== "https:") bad("the link is not https");
  if (/^(localhost|127\.|10\.|192\.168\.)|\.(ts\.net|local|invalid)$/.test(hostname)) bad(`private address ${hostname}`);
}
const secret = JSON.stringify(entries).match(/gh[pousr]_\w{20,}|github_pat_\w+|glpat-[\w-]+|sk-[\w-]{20,}|AKIA\w{16}|Bearer \S+|[\w.+-]+@[\w-]+\.[a-z]{2,}/i);
if (secret) problems.push(`looks like a secret or an e-mail address: ${secret[0].slice(0, 12)}…`);

if (process.argv.includes("--links")) {
  const links = [...new Set(entries.map((e) => e.source.url))];
  console.log(`Opening ${links.length} links`);
  for (let i = 0; i < links.length; i += 4)
    await Promise.all(
      links.slice(i, i + 4).map(async (url) => {
        const r = await fetch(url, { headers: { "user-agent": "link-check" } }).catch((e) => ({ status: e.message }));
        if (r.status !== 200) return problems.push(`${url}: ${r.status}`);
        // A place inside a page has to be there too (matrix.to and the player find theirs with JavaScript).
        const hash = new URL(url).hash.slice(1);
        if (hash && /noeldemartin/.test(url) && !(await r.text()).includes(`id="${hash}"`)) problems.push(`${url}: no such place on the page`);
      })
    );
}
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}

const later = [...changes].filter(([id, after]) => after && SOLID.test(id.split(":").pop())).map(([id]) => id);
const count = (...kinds) => later.filter((id) => kinds.includes(seen.get(id))).length;
const out = {
  reasons: entries.map((e) => [`${e.repo} ${e.commit}`, e.libraries, KINDS.indexOf(e.kind), e.sentence, e.person ?? "", SOURCES.indexOf(e.source.type), e.source.url, e.source.date, ...(e.source.room ? [e.source.room] : [])]),
  sources: SOURCES,
};
writeFileSync(path("public/technology-reasons.json"), JSON.stringify(out) + "\n");
console.log(`${entries.length} entries for ${seen.size} changes. Of ${later.length} changes of libraries for Solid after the start: ${KINDS.map((k) => `${count(k)} ${k}`).join(", ")}, ${later.length - count(...KINDS)} nothing.`);
