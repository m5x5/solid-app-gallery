// Since when each app names which library, from the Git history of its public repository:
//   node scripts/technology.mjs && node scripts/technology-history.mjs [catalog.ttl] [more.ttl …] → public/technology-history.json
// Up to the commit technology.json was read at, so that both files say the same about today.
// Clones hold no file contents and are never checked out; nothing from a repository is run. They go to
// TECH_HISTORY_DIR (default: a folder in the system's temp folder) and are deleted once read. What was read stays
// there, so that only repositories with new commits are cloned again.
import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, statfsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { catalogApps, dependencyFiles, FILES, gh, GITHUB, usedIn } from "./lib-technology.mjs";

const DIR = process.env.TECH_HISTORY_DIR ?? join(tmpdir(), "technology-history");
const AT_ONCE = 6;
const KEEP_FREE = 5e9; // bytes
// Repositories that began as something else: counted from this commit on, where the app itself begins.
const STARTS = {
  "https://github.com/Otto-AA/solid-filemanager": "2019-03-02", // before: react-filemanager, by others, not for Solid
  "https://github.com/Liquid-Surf/easy-penny": "2024-02-21", // before: Penny, by others
};

const run = promisify(execFile);
// Without the user's Git settings, hooks, saved logins or questions; only over https.
const env = { PATH: process.env.PATH, HOME: DIR, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null", GIT_TERMINAL_PROMPT: "0", GIT_ALLOW_PROTOCOL: "https", LC_ALL: "C" };
const git = async (dir, ...args) => (await run("git", ["-c", "core.hooksPath=/dev/null", "-c", "core.quotePath=false", "-c", "gc.auto=0", ...(dir ? ["-C", dir] : []), ...args], { env, maxBuffer: 1 << 30 })).stdout;
/** The same with lines for its input; gives the raw output. */
const gitWith = (dir, input, ...args) =>
  new Promise((ok, no) => {
    const p = spawn("git", ["-c", "core.hooksPath=/dev/null", "-C", dir, ...args], { env, stdio: ["pipe", "pipe", "pipe"] });
    const out = [], err = [];
    p.stdout.on("data", (d) => out.push(d));
    p.stderr.on("data", (d) => err.push(d));
    p.on("error", no);
    p.on("close", (code) => (code ? no(new Error(`git ${args[0]}: ${Buffer.concat(err)}`)) : ok(Buffer.concat(out))));
    p.stdin.end(input.join("\n") + "\n");
  });
const free = () => { const s = statfsSync(DIR); return s.bavail * s.bsize; };
const day = (seconds) => new Date(seconds * 1000).toISOString().slice(0, 10);

/**
 * One commit after the other along the default branch, oldest first. Where a merge joined two histories without a
 * common beginning, the older one is followed: that is the project, the other a branch such as gh-pages.
 */
function line(log) {
  const all = new Map(log.map((l) => { const [id, from, ct, at, mail] = l.split("|"); return [id, { id, parents: from ? from.split(" ") : [], ct: Number(ct), at: Number(at), mail }]; }));
  for (const c of [...all.values()].reverse()) c.root = Math.min(...(c.parents.length ? c.parents.map((p) => all.get(p).root) : [c.ct]));
  const out = [];
  // The date of a commit is never later than that of the one after it, whatever its clock said.
  let latest = Infinity;
  for (let c = all.values().next().value; c; ) {
    const from = c.parents.map((p) => all.get(p)), older = from.find((p) => p.root < from[0].root - 86400 * 30);
    const next = older ?? from[0];
    out.push({ ...c, from: next?.id, t: (latest = Math.min(latest, c.ct)) });
    c = next;
  }
  return out.reverse();
}

/** Text of each blob, fetched together. */
async function contents(dir, ids) {
  if (!ids.length) return new Map();
  for (let i = 0; i < ids.length; i += 2000)
    await gitWith(dir, ids.slice(i, i + 2000), "-c", "fetch.negotiationAlgorithm=noop", "fetch", "-q", "origin", "--no-tags", "--no-write-fetch-head", "--recurse-submodules=no", "--filter=blob:none", "--stdin");
  const raw = await gitWith(dir, ids, "cat-file", "--batch"), out = new Map();
  for (let at = 0; at < raw.length; ) {
    const end = raw.indexOf(10, at), [id, type, size] = raw.toString("latin1", at, end).split(" ");
    if (type !== "blob") throw new Error(`no contents for ${id}`);
    out.set(id, raw.toString("utf8", end + 1, end + 1 + Number(size)));
    at = end + 2 + Number(size);
  }
  return out;
}

/**
 * The history of one repository up to `head`, along the default branch:
 * days: every day somebody other than a bot committed; states: [commit, day, libraries, only for development][] each time a dependency file changed.
 */
async function history(repo, head, sub) {
  const key = createHash("sha256").update([repo, head, sub, CODE].join(" ")).digest("hex").slice(0, 16);
  const file = join(DIR, "read", `${repo.replace(/\W+/g, "-")}-${key}.json`), dir = join(DIR, "clones", key);
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
  if (free() < KEEP_FREE) throw new Error("not enough free disk space");
  rmSync(dir, { recursive: true, force: true });
  try {
    await git(null, "clone", "-q", "--bare", "--filter=blob:none", "--single-branch", "--no-tags", "--template=", `${repo}.git`, dir);
    const commits = line((await git(dir, "log", "--topo-order", "--format=%H|%P|%ct|%at|%ae", head)).trim().split("\n"));
    const by = new Map(commits.map((c, i) => [c.id, i]));
    // The dependency files at each commit that changed one.
    const changes = (await gitWith(dir, commits.map((c) => `${c.id} ${c.from ?? ""}`.trim()), "diff-tree", "--stdin", "--root", "-r", "--raw", "--no-abbrev", "--no-renames", "-z")).toString().split("\0");
    const now = new Map(), at = [];
    let id, changed = false;
    const keep = () => { if (changed) at.push([by.get(id), dependencyFiles([...now.keys()], sub).map((p) => [p, now.get(p)])]); changed = false; };
    for (let i = 0; i < changes.length; i++) {
      const m = changes[i].match(/^:\d+ (\d+) \w+ (\w+) \w/);
      if (!m) {
        if (!changes[i]) continue;
        keep();
        id = changes[i].trim().slice(0, 40);
        continue;
      }
      const path = changes[++i];
      if (!FILES.test(path)) continue;
      changed = true;
      if (m[1].startsWith("100")) now.set(path, m[2]);
      else now.delete(path);
    }
    keep();
    const texts = await contents(dir, [...new Set(at.flatMap(([, f]) => f.map(([, b]) => b)))]);
    const states = at.map(([i, f]) => {
      const { packages } = usedIn(f.map(([p]) => p), f.map(([, b]) => texts.get(b)));
      const names = (dev) => packages.filter((p) => p[3] === dev).map(([r, n]) => `${r}:${n}`);
      return [commits[i].id, day(commits[i].t), names(0), names(1)];
    });
    // The files at the end of each quarter, read a second way.
    for (const q of quarters(day(commits[0].t))) {
      const last = commits.findLastIndex((c) => day(c.t) <= q);
      const tree = new Map((await git(dir, "ls-tree", "-r", "-z", commits[last].id)).split("\0").filter(Boolean).map((l) => l.match(/^(\d+) \w+ (\w+)\t([\s\S]*)$/)).filter((m) => m[1].startsWith("100") && FILES.test(m[3])).map((m) => [m[3], m[2]]));
      const there = dependencyFiles([...tree.keys()], sub).map((p) => `${p} ${tree.get(p)}`).join();
      if (there !== (at.findLast(([i]) => i <= last)?.[1].map((x) => x.join(" ")).join() ?? "")) throw new Error(`two answers for ${q}`);
    }
    const inSub = sub && at.find(([, f]) => f.some(([p]) => p.startsWith(`${sub}/`)));
    const result = {
      begun: day(commits[inSub ? inSub[0] : 0].t), states,
      days: [...new Set(commits.filter((c) => !/\[bot\]|^(renovate|dependabot|greenkeeper)\b/.test(c.mail)).map((c) => day(c.t)))],
      odd: { commits: commits.length, clock: commits.filter((c) => c.ct - c.t > 86400 * 30).length, back: commits.filter((c, i) => i && commits[i - 1].ct - c.ct > 86400 * 30).length, late: commits.filter((c) => c.ct - c.at > 86400 * 90).length },
    };
    mkdirSync(join(DIR, "read"), { recursive: true });
    writeFileSync(file, JSON.stringify(result));
    return result;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// --- What was read before stays valid as long as nothing above changes.
const technology = JSON.parse(readFileSync("public/technology.json", "utf8"));
const CODE = createHash("sha256").update(readFileSync(new URL("./lib-technology.mjs", import.meta.url))).update(readFileSync(new URL(import.meta.url)).toString().split("// ---")[0]).digest("hex");
/** Ends of quarters from a day on; the last one is the day technology.json was read. */
function quarters(from) {
  const out = [];
  for (let y = Number(from.slice(0, 4)); ; y++)
    for (const end of ["03-31", "06-30", "09-30", "12-31"]) {
      if (`${y}-${end}` >= technology.read) return [...out, technology.read];
      if (`${y}-${end}` >= from) out.push(`${y}-${end}`);
    }
}

mkdirSync(join(DIR, "clones"), { recursive: true });
const apps = (await catalogApps(process.argv.slice(2))).filter(([app]) => technology.apps[app]);
const jobs = new Map();
for (const [app, url] of apps) {
  const { repo, commit } = technology.apps[app], sub = url.match(GITHUB)?.[3];
  const key = `${repo} ${sub ?? ""}`;
  if (!jobs.has(key)) jobs.set(key, { repo, commit, sub, apps: [] });
  jobs.get(key).apps.push(app);
}
const queue = [...jobs.values()], failed = [];
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
  for (let j; (j = queue.shift()); ) {
    try {
      j.history = await history(j.repo, j.commit, j.sub);
      const name = j.repo.match(GITHUB), about = name && (await gh(`repos/${name[1]}/${name[2]}`));
      // A copy of another project counts from the day it was made.
      const start = STARTS[j.repo] ?? (about?.fork ? about.created_at.slice(0, 10) : "");
      j.start = start > j.history.begun ? start : j.history.begun;
      if (about && Date.parse(about.created_at) - Date.parse(j.start) > 86400e3 * 90) console.log(`${j.repo}: first commit ${j.start}, on GitHub since ${about.created_at.slice(0, 10)}. Imported?`);
      if (about && Date.parse(j.start) - Date.parse(about.created_at) > 86400e3 * 60 && !start && !j.sub) console.log(`${j.repo}: first commit ${j.start}, on GitHub since ${about.created_at.slice(0, 10)}. Older history missing?`);
      const { clock, back } = j.history.odd;
      if (clock || back) console.log(`${j.repo}: commits with a wrong date:`, clock + back);
    } catch (e) {
      failed.push(`${j.repo}: ${String(e.message ?? e).slice(0, 300)}`);
    }
  }
}));

/** What the file keeps of one app: only when a library came or went, as seen at the ends of the quarters. */
function kept({ repo, start, history: { states, days } }) {
  const commits = [], libs = {};
  const commit = (id, date) => {
    const i = commits.findIndex(([c, d]) => c === id.slice(0, 10) && d === date);
    return i < 0 ? commits.push([id.slice(0, 10), date]) - 1 : i;
  };
  let before = new Set(), from = -1;
  for (const q of quarters(start)) {
    const to = states.findLastIndex(([, d]) => d <= q);
    if (to < 0) continue;
    const now = new Set(states[to][2]);
    for (const lib of new Set([...before, ...now])) {
      if (before.has(lib) === now.has(lib)) continue;
      // The commit of this quarter that made the difference; what was there at the start belongs to the start.
      let i = to;
      while (i - 1 > from && states[i - 1][2].includes(lib) === now.has(lib)) i--;
      const c = commit(states[i][0], states[i][1] > start ? states[i][1] : start);
      // Kept for development only: a different thing from being dropped.
      (libs[lib] ??= []).push(!now.has(lib) && states[i][3].includes(lib) ? ~c : c);
    }
    before = now;
    from = to;
  }
  const worked = quarters(start).map((q) => days.findLast((d) => d <= q)).filter((d, i, all) => d && d !== all[i - 1]);
  return { repo, start, worked, commits, libs };
}

const out = {};
for (const j of jobs.values()) if (j.history) for (const app of j.apps) out[app] = kept(j);
// Today must be what technology.json says.
for (const [app, h] of Object.entries(out)) {
  const now = new Set(Object.keys(h.libs).filter((l) => h.libs[l].length % 2));
  const said = new Set(technology.apps[app].packages.filter((p) => !p[3]).map(([r, n]) => `${r}:${n}`));
  const more = [...now].filter((l) => !said.has(l)), less = [...said].filter((l) => !now.has(l));
  if (more.length || less.length) console.log(`${h.repo} differs from technology.json: ${more.length} more, ${less.length} fewer:`, [...more, ...less].slice(0, 5).join(", "), "…");
}
writeFileSync("public/technology-history.json", JSON.stringify({ read: technology.read, apps: out }));
console.log(`${Object.keys(out).length} of ${Object.keys(technology.apps).length} apps from ${new Set([...jobs.values()].filter((j) => j.history).map((j) => j.repo)).size} repositories.`, failed.length ? `Not read: ${failed.join("; ")}` : "");
