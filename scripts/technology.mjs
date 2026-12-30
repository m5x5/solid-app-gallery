// What each app is built with, read from its public repository:
//   node scripts/technology.mjs [catalog.ttl] [more.ttl …] → public/technology.json, src/data/apps-with-technology.json
// Languages, license and commit come from GitHub (through the signed-in `gh`) or GitLab, packages from the
// dependency files at that commit. Only packages a project names itself, not those its packages bring along.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { catalogApps, dependencyFiles, get, gh, GITHUB, GITLAB, MIRRORS, usedIn } from "./lib-technology.mjs";

async function github(url) {
  const m = url.match(GITHUB);
  if (!m) return null;
  const info = await gh(`repos/${m[1]}/${m[2]}`), repo = info?.full_name;
  const commit = repo && (await gh(`repos/${repo}/commits/${info.default_branch}`));
  if (!commit) return null;
  const [tree, languages] = await Promise.all([gh(`repos/${repo}/git/trees/${commit.sha}?recursive=1`), gh(`repos/${repo}/languages`)]);
  const total = Object.values(languages ?? {}).reduce((a, b) => a + b, 0);
  return {
    url: `https://github.com/${repo}`, commit: commit.sha, date: commit.commit.committer.date.slice(0, 10), license: info.license?.spdx_id, archived: info.archived || undefined, sub: m[3],
    languages: Object.entries(languages ?? {}).map(([n, b]) => [n, Math.round((b / total) * 1000) / 10]),
    paths: (tree?.tree ?? []).filter((x) => x.type === "blob").map((x) => x.path), file: (p) => `https://github.com/${repo}/blob/${commit.sha}/${encodeURI(p)}`, raw: (p) => `https://raw.githubusercontent.com/${repo}/${commit.sha}/${encodeURI(p)}`,
  };
}
async function gitlab(url) {
  const m = url.match(GITLAB);
  if (!m) return null;
  const api = `https://${m[1]}/api/v4/projects/${encodeURIComponent(m[2])}`, info = await get(`${api}?license=true`, "json");
  const commit = info && (await get(`${api}/repository/commits/${info.default_branch}`, "json"));
  if (!commit) return null;
  const languages = await get(`${api}/languages`, "json"), tree = [];
  for (let page = 1; page <= 50; page++) {
    const part = (await get(`${api}/repository/tree?recursive=true&per_page=100&page=${page}`, "json")) ?? [];
    tree.push(...part);
    if (part.length < 100) break;
  }
  return {
    url: info.web_url, commit: commit.id, date: commit.committed_date.slice(0, 10), license: { mit: "MIT", "gpl-3.0": "GPL-3.0", "agpl-3.0": "AGPL-3.0", "apache-2.0": "Apache-2.0" }[info.license?.key] ?? info.license?.name, archived: info.archived || undefined,
    languages: Object.entries(languages ?? {}).map(([n, p]) => [n, Math.round(p * 10) / 10]),
    paths: tree.filter((x) => x.type === "blob").map((x) => x.path), file: (p) => `${info.web_url}/-/blob/${commit.id}/${encodeURI(p)}`, raw: (p) => `${info.web_url}/-/raw/${commit.id}/${encodeURI(p)}`,
  };
}

async function read(url) {
  const at = MIRRORS[url] ?? url, r = (await github(at)) ?? (await gitlab(at));
  if (!r) return null;
  const found = dependencyFiles(r.paths, r.sub);
  const texts = await Promise.all(found.map((p) => get(r.raw(p))));
  const { files, packages } = usedIn(found, texts);
  const { url: repo, commit, date, license, archived, languages } = r;
  return { repo, commit, date, license: license === "NOASSERTION" ? "Other" : license, archived, languages: languages.filter(([, p]) => p >= 0.5), files: files.map((p) => [p, r.file(p)]), packages };
}

const apps = await catalogApps(process.argv.slice(2));
const urls = [...new Set(apps.map(([, u]) => u))], done = new Map();
const queue = [...urls];
await Promise.all(Array.from({ length: 10 }, async () => { for (let u; (u = queue.shift()); ) done.set(u, await read(u)); }));
const out = {};
// A repository that can't be read right now keeps what was known before.
const before = existsSync("public/technology.json") ? JSON.parse(readFileSync("public/technology.json", "utf8")).apps : {};
for (const [app, url] of apps) {
  const now = done.get(url) ?? before[app];
  if (now) out[app] = now;
}
writeFileSync("public/technology.json", JSON.stringify({ read: new Date().toISOString().slice(0, 10), apps: out }));
// Which apps have the tab at all: small enough to ship with the page.
writeFileSync("src/data/apps-with-technology.json", JSON.stringify(Object.keys(out).sort(), null, 1) + "\n");
console.log(`${Object.keys(out).length} of ${apps.length} apps;`, Object.values(out).filter((x) => !x.packages.length).length, "without packages; not readable:", urls.filter((u) => !done.get(u)));
