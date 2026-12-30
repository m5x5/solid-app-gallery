// Shared by technology.mjs (what each app is built with today) and technology-history.mjs (since when).
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { promisify } from "node:util";
import { Parser, Store } from "n3";

const CATALOG = "https://pod.mpeters.dev/test/solid-gallery/catalog.ttl";
// Repositories GitHub knows under another address than the catalog.
export const MIRRORS = { "https://git.dokie.li/": "https://github.com/dokieli/dokieli" };
const run = promisify(execFile);
export const gh = async (path) => {
  try {
    return JSON.parse((await run("gh", ["api", path], { maxBuffer: 1 << 28 })).stdout);
  } catch {
    return null;
  }
};
export const get = async (url, as = "text", tries = 4) => {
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

/** Owner, repository and folder of an address on GitHub. */
export const GITHUB = /^https?:\/\/(?:www\.)?gi(?:t)?hub\.com\/([^/]+)\/([^/#?]+?)(?:\.git)?(?:\/tree\/[^/]+\/(.*?))?\/?(?:[#?].*)?$/;
/** Host and project of an address on GitLab. */
export const GITLAB = /^https:\/\/(gitlab\.[\w.]+)\/([^#?]+?)(?:\.git)?\/?$/;

export const FILES = /(^|\/)(package\.json|pubspec\.yaml|Cargo\.toml|requirements\.txt|pyproject\.toml|setup\.cfg|bower\.json|pom\.xml|build\.gradle(\.kts)?|libs\.versions\.toml|composer\.json|go\.mod|shadow-cljs\.edn|deps\.edn)$/;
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

/** The dependency files that count for an app: its own folder and the files at the top, in a repository with several. */
export function dependencyFiles(paths, sub) {
  const flutter = paths.some((p) => /(^|\/)pubspec\.yaml$/.test(p));
  return paths
    .filter((p) => FILES.test(p) && !SKIP.test(p) && !(flutter && /(^|\/)(android|ios|macos|linux|windows)\//.test(p)) && (!sub || p.startsWith(`${sub}/`) || !p.includes("/")))
    .sort((a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b))
    .slice(0, 40);
}

/** The files that name packages, and those packages: [registry, name, version, dev][]. */
export function usedIn(found, texts) {
  const own = new Set();
  texts.forEach((t, i) => {
    if (t && found[i].endsWith("package.json")) own.add(t.match(/^\s*"name"\s*:\s*"([^"]+)"/m)?.[1]);
    if (t && found[i].endsWith("pubspec.yaml")) own.add(t.match(/^name:\s*(\S+)/m)?.[1]);
  });
  const all = new Map(), files = [];
  texts.forEach((t, i) => {
    const list = t ? packages(found[i], t).filter(([, n, v]) => !own.has(n) && !/^(workspace|file|link):/.test(v)) : [];
    if (!list.length) return;
    files.push(found[i]);
    for (const [reg, n, v, dev] of list) {
      const k = `${reg} ${n}`, seen = all.get(k);
      if (!seen) all.set(k, [reg, n, /^(git|https?:|github:)/.test(v) ? "from Git" : v.replace(/^any$|^\*$|^npm:/, ""), dev ?? 0]);
      else if (!dev) seen[3] = 0;
    }
  });
  return { files, packages: [...all.values()].sort((a, b) => a[3] - b[3] || a[1].localeCompare(b[1])) };
}

/** [app, repository address][] from the live catalog, or the files named; prepared entries can be added as a further file. */
export async function catalogApps(named) {
  const sources = named.length ? named.map((f) => readFileSync(f, "utf8")) : [await get(CATALOG)];
  const store = new Store(sources.flatMap((ttl) => new Parser({ baseIRI: CATALOG }).parse(ttl)));
  return store.getQuads(null, null, null, null).filter((q) => /[#/]repository$/.test(q.predicate.value)).map((q) => [q.subject.value, q.object.value]);
}
