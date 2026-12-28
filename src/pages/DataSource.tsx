import { useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { ADMIN_INBOX, CATALOG_URL, GALLERY_ROOT, JOURNEYS_BASE, SCREENS_BASE, VIDEOS_BASE } from "@/config";
import { DataSourceIcon } from "@/components/DataSourceIcon";
import { apps, participation, screenFrames } from "@/lib/apps";
import { JsonLd, breadcrumbJsonLd, catalogDatasetJsonLd, useHead } from "@/lib/seo";

// Where the gallery's data is, for people and for programs: the icon in the
// header leads here. Programs don't need the page: index.html links the catalog
// and /dataset.ttl, which describes the same places (keep the two in step).

type Place = { label: string; what: string; href: string };

const DATA: Place[] = [
  { label: "Apps", what: "Every app with its description, makers, links and screenshots (Turtle or JSON-LD).", href: CATALOG_URL },
  { label: "Comments", what: "One folder per screen or journey step, each comment a Web Annotation.", href: `${GALLERY_ROOT}comments/` },
  { label: "Marked data", what: "Boxes people drew on screenshots, with the RDF term each one shows.", href: `${GALLERY_ROOT}regions/` },
  ...(JOURNEYS_BASE
    ? [{ label: "User journeys", what: "One User Journey Graph per app, with the requests it sends to the pod.", href: `${JOURNEYS_BASE}index.ttl` }]
    : []),
  { label: "Screenshots", what: "The picture files.", href: SCREENS_BASE },
  { label: "Videos", what: "Screen recordings.", href: VIDEOS_BASE },
];

const MACHINES: Place[] = [
  { label: "Dataset description", what: "Where the apps, comments and marked data are, in one RDF file (DCAT and VoID).", href: "/dataset.ttl" },
  { label: "Shapes", what: "What an app, a screenshot and a comment look like, as SHACL or LinkML.", href: "/shapes/gallery-shacl" },
  { label: "Guide for AI agents", what: "How to read and query the gallery, in plain text.", href: "/llms.txt" },
  { label: "Notification inbox", what: "Where new submissions are announced (Linked Data Notifications). Takes POST requests; only moderators can read it.", href: ADMIN_INBOX },
];

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() =>
        navigator.clipboard.writeText(text).then(
          () => {
            setDone(true);
            setTimeout(() => setDone(false), 1500);
          },
          () => {}
        )
      }
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
    >
      {done ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
    </button>
  );
}

const Places = ({ title, places }: { title: string; places: Place[] }) => (
  <section className="mt-10">
    <h2 className="text-lg font-semibold">{title}</h2>
    <ul className="mt-2 divide-y divide-border border-y border-border">
      {places.map((p) => {
        const url = new URL(p.href, window.location.origin).href;
        return (
          <li key={p.label} className="flex items-center gap-2 py-3">
            <div className="min-w-0 flex-1">
              <a href={p.href} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 font-medium hover:underline">
                {p.label} <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              </a>
              <p className="text-sm text-muted-foreground">{p.what}</p>
              <p className="truncate font-mono text-xs text-muted-foreground" title={url}>
                {url}
              </p>
            </div>
            <CopyButton text={url} label={`Copy the address of ${p.label}`} />
          </li>
        );
      })}
    </ul>
  </section>
);

export function DataSource() {
  const origin = window.location.origin;
  const description = "Where the Solid Gallery's data is: open RDF in a public Solid Pod, for people and for programs.";
  useHead({ title: "Data source", description, path: "/data" });
  const command = `curl -H "Accept: application/ld+json" ${CATALOG_URL}`;
  return (
    <div className="mx-auto max-w-[760px] px-4 py-10 md:px-8">
      <JsonLd
        data={[
          breadcrumbJsonLd([
            { name: "Solid Gallery", url: `${origin}/` },
            { name: "Data source", url: `${origin}/data` },
          ]),
          catalogDatasetJsonLd({
            pageUrl: `${origin}/data`,
            catalogUrl: CATALOG_URL,
            galleryRoot: GALLERY_ROOT,
            screensBase: SCREENS_BASE,
            videosBase: VIDEOS_BASE,
            appCount: apps.length,
            screenCount: [...apps, ...participation].reduce((n, a) => n + screenFrames(a.id).length, 0),
          }),
        ]}
      />
      <h1 className="flex items-center gap-3 text-3xl font-bold">
        <DataSourceIcon className="h-8 w-8 text-brand" /> Data source
      </h1>
      <p className="mt-3 max-w-prose text-muted-foreground">
        This site has no database. Everything on it is read from a public Solid Pod, and you or your program can read the same files
        without an account.
      </p>
      <Places title="The data" places={DATA} />
      <Places title="For programs" places={MACHINES} />
      <section className="mt-10">
        <h2 className="text-lg font-semibold">Try it</h2>
        <div className="mt-2 flex items-center gap-2 rounded-xl bg-card py-2 pl-4 pr-2">
          <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap py-1 text-xs">{command}</code>
          <CopyButton text={command} label="Copy the command" />
        </div>
      </section>
    </div>
  );
}
