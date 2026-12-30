import { useState, type ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { COLOR, PAGE, SOLID, useTechnology, type AppTechnology, type Package } from "@/lib/technology";

// What one app is built with, from its public repository.

/** Shares of the code as one bar, named below it, as on a GitHub repository. */
function Languages({ list }: { list: AppTechnology["languages"] }) {
  // Languages under half a percent are left out of the file.
  const other = Math.round((100 - list.reduce((sum, [, p]) => sum + p, 0)) * 10) / 10;
  const all = other >= 0.1 ? [...list, ["Other", other] as [string, number]] : list;
  return (
    <section>
      <h3 className="text-base font-semibold">Languages</h3>
      <div aria-hidden="true" className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full">
        {all.map(([name, percent]) => (
          <span key={name} title={`${name} ${percent}%`} className="min-w-0.5 bg-muted-foreground/40" style={{ flex: `${percent} 0 0`, backgroundColor: COLOR[name] }} />
        ))}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
        {all.map(([name, percent]) => (
          <li key={name} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="size-2.5 rounded-full bg-muted-foreground/40 ring-1 ring-foreground/15"
              style={{ backgroundColor: COLOR[name] }}
            />
            <span>
              {name} <span className="text-muted-foreground tabular-nums">{percent.toFixed(1)}%</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const date = (iso: string) => new Date(iso).toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const link = "underline decoration-border underline-offset-4 hover:decoration-foreground";

function Packages({ title, list }: { title: string; list: Package[] }) {
  if (!list.length) return null;
  return (
    <section className="mt-10">
      <h3 className="text-base font-semibold">
        {title} <span className="ml-1 font-normal text-muted-foreground">{list.length}</span>
      </h3>
      <ul className="mt-3 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
        {list.map(([registry, name, version]) => (
          <li key={`${registry} ${name}`} className="flex items-baseline justify-between gap-4 border-b py-2 text-sm">
            <a href={PAGE[registry](name)} target="_blank" rel="noreferrer" className="min-w-0 [overflow-wrap:anywhere] hover:underline">
              {name}
            </a>
            <span className="max-w-[45%] shrink-0 truncate text-muted-foreground tabular-nums" title={version}>
              {version}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const Fact = ({ name, children }: { name: string; children: ReactNode }) => (
  <div>
    <dt className="text-sm text-muted-foreground">{name}</dt>
    <dd className="mt-1 text-sm">{children}</dd>
  </div>
);

export default function Technology({ appId, appName }: { appId: string; appName: string }) {
  const { data, failed } = useTechnology();
  const [find, setFind] = useState("");

  if (failed) return <p className="text-sm text-muted-foreground">The list of packages could not be loaded. Reload the page to try again.</p>;
  if (!data) return <p className="text-sm text-muted-foreground">Loading…</p>;
  const app = data.apps[appId];
  if (!app) return <p className="text-sm text-muted-foreground">Nothing is known about the technology of {appName} yet.</p>;

  const q = find.trim().toLowerCase();
  const shown = app.packages.filter((p) => p[1].toLowerCase().includes(q));
  const solid = shown.filter((p) => !p[3] && SOLID.test(p[1]));
  const rest = shown.filter((p) => !p[3] && !SOLID.test(p[1]));
  const dev = shown.filter((p) => p[3]);

  return (
    <div>
      {app.languages.length > 0 && <Languages list={app.languages} />}
      <dl className="mt-8 flex flex-wrap gap-x-16 gap-y-5">
        {app.license && <Fact name="License">{app.license}</Fact>}
        <Fact name="Last change to the code">
          {date(app.date)}
          {app.archived && <span className="text-muted-foreground"> · archived</span>}
        </Fact>
      </dl>

      {app.packages.length > 12 && (
        <Input
          type="search"
          value={find}
          onChange={(e) => setFind(e.target.value)}
          placeholder="Find a package"
          aria-label="Find a package"
          className="mt-8 max-w-xs"
        />
      )}
      <Packages title="Solid and linked data" list={solid} />
      <Packages title={solid.length ? "Other packages" : "Packages"} list={rest} />
      <Packages title="Only for development" list={dev} />
      {!shown.length && (
        <p className="mt-8 text-sm text-muted-foreground">
          {q ? `No package matches “${find.trim()}”.` : `No packages found: the repository has no dependency file the gallery can read.`}
        </p>
      )}

      <p className="mt-10 max-w-prose text-sm text-muted-foreground">
        Read on {date(data.read)} from{" "}
        <a href={app.repo} target="_blank" rel="noreferrer" className={link}>
          the public repository
        </a>
        {app.files.length > 0 && (
          <>
            {" "}
            (
            {app.files.slice(0, 4).map(([path, url], i) => (
              <span key={path}>
                {i > 0 && ", "}
                <a href={url} target="_blank" rel="noreferrer" className={`${link} [overflow-wrap:anywhere]`}>
                  {path}
                </a>
              </span>
            ))}
            {app.files.length > 4 && ` and ${app.files.length - 4} more`})
          </>
        )}
        . Packages that these packages use themselves are not listed.
      </p>
    </div>
  );
}
