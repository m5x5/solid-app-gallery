// What each app is built with, read from its public repository:
//   node scripts/technology.mjs [catalog.ttl] [more.ttl …] → public/technology.json, src/data/apps-with-technology.json
// Languages, license and commit come from GitHub (through the signed-in `gh`) or GitLab, packages from the
// dependency files at that commit. Only packages a project names itself, not those its packages bring along.
import { execFile } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { promisify } from "node:util";
import { Parser, Store } from "n3";

const CATALOG = "https://pod.mpeters.dev/test/solid-gallery/catalog.ttl";
// Repositories GitHub knows under another address than the catalog.
const MIRRORS = { "https://git.dokie.li/": "https://github.com/dokieli/dokieli" };
const run = promisify(execFile);
const gh = async (path) => {
  try {
    return JSON.parse((await run("gh", ["api", path], { maxBuffer: 1 << 28 })).stdout);
  } catch {
    return null;
  }
};
const get = async (url, as = "text", tries = 4) => {
  const r = await fetch(url).catch(() => null);
  if (r?.ok) return r[as]();
  // Missing is an answer; a busy or unreachable server is asked again.
  if (tries > 1 && (!r || r.status === 429 || r.status >= 500)) {
    await new Promise((ok) => setTimeout(ok, 1500 * (5 - tries)));
    return get(url, as, tries - 1);
  }
  console.warn("not read:", r?.status ?? "no answer", url);
  return null;
};

const FILES = /(^|\/)(package\.json|pubspec\.yaml|Cargo\.toml|requirements\.txt|pyproject\.toml|setup\.cfg|bower\.json|pom\.xml|build\.gradle(\.kts)?|libs\.versions\.toml|composer\.json|go\.mod|shadow-cljs\.edn|deps\.edn)$/;
const SKIP = /(^|\/)(node_modules|bower_components|dist|build|vendor|examples?|fixtures?|tests?|__tests__|e2e|docs?|templates?|\.yarn)\//;

// Sections of a TOML or pubspec file: { name: [lines] }
const toml = (t) => {
  const out = {};
  let cur = (out[""] = []);
  for (const l of t.split("\n")) {
    const h = l.match(/^\s*\[+([^\]]+)\]+/);
    if (h) cur = out[h[1].trim()] ??= [];
    else cur.push(l);
  }
  return out;
};
const version = (v) => (/^["']/.test(v) ? v.slice(1).split(/["']/)[0] : v.match(/version\s*=\s*"([^"]+)"/)?.[1] ?? "");
const keys = (lines = []) => lines.map((l) => l.match(/^\s*["']?([\w.-]+)["']?\s*=\s*(.+)$/)).filter(Boolean).map((m) => [m[1], version(m[2])]);

/** [registry, name, version, dev?][] of one dependency file. */
function packages(path, text) {
  const file = path.split("/").pop();
  if (file === "bower.json") {
    try {
      const j = JSON.parse(text);
      return [...Object.entries(j.dependencies ?? {}).map(([n, v]) => ["bower", n, /[/:]/.test(v) ? v.split("#")[1] ?? "" : v]), ...Object.entries(j.devDependencies ?? {}).map(([n, v]) => ["bower", n, /[/:]/.test(v) ? v.split("#")[1] ?? "" : v, 1])];
    } catch {
      return [];
    }
  }
  if (file === "setup.cfg") {
    const list = text.match(/^install_requires\s*=[ \t]*((?:.*)(?:\n[ \t]+.*)*)/m)?.[1] ?? "";
    return list.split("\n").map((l) => l.trim().match(/^([A-Za-z][\w.-]*)(?:\[[^\]]*\])?\s*([^;#]*)/)).filter(Boolean).map((m) => ["pypi", m[1], m[2].trim()]);
  }
  if (file === "package.json" || file === "composer.json") {
    let j;
    try {
      j = JSON.parse(text);
    } catch {
      return [];
    }
    const of = (o, dev) => Object.entries(o ?? {}).filter(([n]) => file === "package.json" || n.includes("/")).map(([n, v]) => [file === "package.json" ? "npm" : "packagist", n, String(v), dev]);
    return file === "package.json" ? [...of(j.dependencies), ...of(j.peerDependencies), ...of(j.optionalDependencies), ...of(j.devDependencies, 1)] : [...of(j.require), ...of(j["require-dev"], 1)];
  }
  if (file === "pubspec.yaml") {
    let part = "";
    return text.split("\n").flatMap((l) => {
      const top = l.match(/^(\w+):/);
      if (top) part = top[1];
      const m = /^(dev_)?dependencies$/.test(part) && l.match(/^ {2}([a-z]\w*):\s*(?:["']?([^"'#\s][^"'#]*))?/);
      return m && !/^flutter(_test|_localizations|_web_plugins|_driver)?$|^integration_test$/.test(m[1]) ? [["pub", m[1], (m[2] ?? "").trim(), part === "dev_dependencies" ? 1 : undefined]] : m && m[1] === "flutter" ? [["sdk", "flutter", ""]] : [];
    });
  }
  if (file === "Cargo.toml") return Object.entries(toml(text)).flatMap(([s, l]) => (/(^|\.)(dev-|build-)?dependencies$/.test(s) ? keys(l).map(([n, v]) => ["crates", n, v, /dev-|build-/.test(s) ? 1 : undefined]) : []));
  if (file === "requirements.txt") return text.split("\n").map((l) => l.match(/^([A-Za-z][\w.-]*)(?:\[[^\]]*\])?\s*([=<>~!]=?[^#;\s]*)?/)).filter(Boolean).map((m) => ["pypi", m[1], m[2] ?? ""]);
  if (file === "pyproject.toml") {
    const s = toml(text), list = s.project?.join("\n").match(/^dependencies\s*=\s*\[([\s\S]*?)^\s*\]/m)?.[1] ?? s.project?.join("\n").match(/^dependencies\s*=\s*\[(.*)\]/m)?.[1] ?? "";
    return [...[...list.matchAll(/["']([A-Za-z][\w.-]*)(?:\[[^\]]*\])?\s*([^"';]*)/g)].map((m) => ["pypi", m[1], m[2].trim()]), ...keys(s["tool.poetry.dependencies"]).filter(([n]) => n !== "python").map(([n, v]) => ["pypi", n, v])];
  }
  if (file === "pom.xml") return [...text.replace(/<dependencyManagement>[\s\S]*?<\/dependencyManagement>/g, "").matchAll(/<dependency>([\s\S]*?)<\/dependency>/g)].map(([, d]) => { const f = (t) => d.match(new RegExp(`<${t}>([^<]+)`))?.[1].trim() ?? ""; return ["maven", `${f("groupId")}:${f("artifactId")}`, f("version").startsWith("$") ? "" : f("version"), f("scope") === "test" ? 1 : undefined]; });
  if (file.startsWith("build.gradle")) return [...text.matchAll(/^\s*(\w*(?:[iI]mplementation|[aA]pi|kapt|ksp))\s*\(?\s*["']([\w.-]+:[\w.-]+)(?::([^"'$]+))?["']/gm)].map((m) => ["maven", m[2], m[3] ?? "", /test/i.test(m[1]) ? 1 : undefined]);
  if (file === "libs.versions.toml") {
    const s = toml(text), v = Object.fromEntries(keys(s.versions));
    return (s.libraries ?? []).flatMap((l) => {
      const n = l.match(/module\s*=\s*"([^"]+)"/)?.[1] ?? (l.match(/group\s*=\s*"([^"]+)"/) && `${l.match(/group\s*=\s*"([^"]+)"/)[1]}:${l.match(/name\s*=\s*"([^"]+)"/)?.[1]}`);
      const alias = l.match(/^\s*([\w-]+)/)?.[1] ?? "";
      return n ? [["maven", n, v[l.match(/version\.ref\s*=\s*"([^"]+)"/)?.[1]] ?? l.match(/version\s*=\s*"([^"]+)"/)?.[1] ?? "", /test|junit|espresso/i.test(alias + n) ? 1 : undefined]] : [];
    });
  }
  if (file === "go.mod") return [...text.matchAll(/^\s*(?:require\s+)?([\w.-]+\.[a-z]+\/\S+)\s+(v\S+)(?!.*\/\/ indirect).*$/gm)].filter((m) => !/^\s*(module|replace)/.test(m[0]) && !m[0].includes("// indirect")).map((m) => ["go", m[1], m[2]]);
  return [...text.matchAll(/([a-z][\w.-]*(?:\/[\w.-]+)?)\s+(?:\{\s*:mvn\/version\s+)?"(\d[^"]*)"/g)].map((m) => ["clojars", m[1], m[2]]); // *.edn
}

async function github(url) {
  const m = url.match(/^https?:\/\/(?:www\.)?gi(?:t)?hub\.com\/([^/]+)\/([^/#?]+?)(?:\.git)?(?:\/tree\/[^/]+\/(.*?))?\/?(?:[#?].*)?$/);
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
  const m = url.match(/^https:\/\/(gitlab\.[\w.]+)\/([^#?]+?)(?:\.git)?\/?$/);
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
  const flutter = r.paths.some((p) => /(^|\/)pubspec\.yaml$/.test(p));
  // In a repository with several apps: the app's own folder and the files at the top.
  const found = r.paths
    .filter((p) => FILES.test(p) && !SKIP.test(p) && !(flutter && /(^|\/)(android|ios|macos|linux|windows)\//.test(p)) && (!r.sub || p.startsWith(`${r.sub}/`) || !p.includes("/")))
    .sort((a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b))
    .slice(0, 40);
  const texts = await Promise.all(found.map((p) => get(r.raw(p)))), own = new Set();
  texts.forEach((t, i) => {
    if (t && found[i].endsWith("package.json")) own.add(t.match(/^\s*"name"\s*:\s*"([^"]+)"/m)?.[1]);
    if (t && found[i].endsWith("pubspec.yaml")) own.add(t.match(/^name:\s*(\S+)/m)?.[1]);
  });
  const all = new Map(), files = [];
  texts.forEach((t, i) => {
    const list = t ? packages(found[i], t).filter(([, n, v]) => !own.has(n) && !/^(workspace|file|link):/.test(v)) : [];
    if (!list.length) return;
    files.push([found[i], r.file(found[i])]);
    for (const [reg, n, v, dev] of list) {
      const k = `${reg} ${n}`, seen = all.get(k);
      if (!seen) all.set(k, [reg, n, /^(git|https?:|github:)/.test(v) ? "from Git" : v.replace(/^any$|^\*$|^npm:/, ""), dev ?? 0]);
      else if (!dev) seen[3] = 0;
    }
  });
  const { url: repo, commit, date, license, archived, languages } = r;
  return { repo, commit, date, license: license === "NOASSERTION" ? "Other" : license, archived, languages: languages.filter(([, p]) => p >= 0.5), files, packages: [...all.values()].sort((a, b) => a[3] - b[3] || a[1].localeCompare(b[1])) };
}

// The live catalog, or the files named; prepared entries can be added as a further file.
const sources = process.argv.length > 2 ? process.argv.slice(2).map((f) => readFileSync(f, "utf8")) : [await get(CATALOG)];
const store = new Store(sources.flatMap((ttl) => new Parser({ baseIRI: CATALOG }).parse(ttl)));
const apps = store.getQuads(null, null, null, null).filter((q) => /[#/]repository$/.test(q.predicate.value)).map((q) => [q.subject.value, q.object.value]);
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
