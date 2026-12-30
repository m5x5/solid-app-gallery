import { useEffect, useState } from "react";

// What an app is built with, from its public repository (public/technology.json, made by scripts/technology.mjs).

export type Registry = "npm" | "pub" | "crates" | "pypi" | "packagist" | "maven" | "go" | "clojars" | "bower" | "sdk";
export type Package = [registry: Registry, name: string, version: string, dev: 0 | 1];
export interface AppTechnology {
  repo: string;
  commit: string;
  date: string;
  license?: string;
  archived?: boolean;
  languages: [name: string, percent: number][];
  files: [path: string, url: string][];
  packages: Package[];
}
export interface TechnologyFile {
  read: string;
  apps: Record<string, AppTechnology>;
}

let file: Promise<TechnologyFile> | undefined;
const load = () =>
  (file ??= fetch("/technology.json")
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.json() as Promise<TechnologyFile>;
    })
    .catch((e) => {
      file = undefined; // try again next time
      throw e;
    }));

/** What to call a library that shares its name with one elsewhere. */
export const REGISTRY: Record<Registry, string> = { npm: "JavaScript", pub: "Dart", crates: "Rust", pypi: "Python", packagist: "PHP", maven: "Java", go: "Go", clojars: "Clojure", bower: "Bower", sdk: "SDK" };

export const PAGE: Record<Registry, (name: string) => string> = {
  npm: (n) => `https://www.npmjs.com/package/${n}`,
  pub: (n) => `https://pub.dev/packages/${n}`,
  crates: (n) => `https://crates.io/crates/${n}`,
  pypi: (n) => `https://pypi.org/project/${n}/`,
  packagist: (n) => `https://packagist.org/packages/${n}`,
  maven: (n) => `https://mvnrepository.com/artifact/${n.replace(":", "/")}`,
  go: (n) => `https://pkg.go.dev/${n}`,
  clojars: (n) => `https://mvnrepository.com/artifact/${n.includes("/") ? n : `${n}/${n}`}`,
  bower: (n) => `https://libraries.io/bower/${n}`,
  sdk: () => "https://flutter.dev",
};

/** Packages for Solid, linked data and the formats around them. */
export const SOLID =
  /@inrupt\/|solid(?!-svg-icons|-?js\b)|soukai|aerogel|comunica|pod-?os\b|@ldo\/|\bldo\b|ldflex|rdf|\bn3\b|sparql|jsonld|shacl|shex|turtle(?!socks)|ttl2|tripledoc|mashlib|webid|\bdpop|linked-?data|activitystreams|levelgraph|oxigraph/i;

/** The colours GitHub gives languages. */
export const COLOR: Record<string, string> = {
  Batchfile: "#C1F12E", Blade: "#f7523f", C: "#555555", "C++": "#f34b7d", CMake: "#DA3434", CSS: "#663399", Clojure: "#db5855", Dart: "#00B4AB",
  Dockerfile: "#384d54", EJS: "#a91e50", Fluent: "#ffcc33", Gherkin: "#5B2063", Go: "#00ADD8", HTML: "#e34c26", Handlebars: "#f7931e",
  "Inno Setup": "#264b99", Java: "#b07219", JavaScript: "#f1e05a", "Jupyter Notebook": "#DA5B0B", Kotlin: "#A97BFF", MDX: "#fcb32c",
  Makefile: "#427819", Nix: "#7e7eff", "Objective-C": "#438eff", PHP: "#4F5D95", Pug: "#a86454", Python: "#3572A5", Ruby: "#701516",
  Rust: "#dea584", SCSS: "#c6538c", Shell: "#89e051", Starlark: "#76d275", Svelte: "#ff3e00", Swift: "#F05138", TypeScript: "#3178c6", Vue: "#41b883",
};

/** The whole file; `failed` when it could not be loaded. */
export function useTechnology(): { data?: TechnologyFile; failed: boolean } {
  const [data, setData] = useState<TechnologyFile>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    load().then(
      (d) => alive && setData(d),
      () => alive && setFailed(true)
    );
    return () => {
      alive = false;
    };
  }, []);
  return { data, failed };
}
