import { useMemo, useState, type ReactNode } from "react";
import { topShapes, useAllRegions } from "@/lib/regions";
import { curie } from "@/lib/vocab";
import { Link } from "react-router-dom";
import { SlidersHorizontal } from "lucide-react";
import {
  apps,
  categories,
  statuses,
  qualityRank,
  appHasDevice,
  screenPatternCounts,
  flowActionCounts,
} from "@/lib/apps";
import { DiscoverCard } from "@/components/cards";
import { useDevice } from "@/lib/device-context";
import { useHead, JsonLd, siteJsonLd, itemListJsonLd } from "@/lib/seo";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";

const TABS = ["Latest", "Most popular"] as const;
type Tab = (typeof TABS)[number];
const RECENTLY_ADDED_WINDOW_MS = 90 * 24 * 60 * 60 * 1000;

function homePriority(app: (typeof apps)[number], now: number): number {
  if (app.showUpdated) return 0;
  const addedAt = app.dateSubmitted ? Date.parse(app.dateSubmitted) : NaN;
  if (Number.isFinite(addedAt) && now - addedAt >= 0 && now - addedAt < RECENTLY_ADDED_WINDOW_MS)
    return 1;
  return 2;
}

const FLOW_ACTION_LABELS: Record<string, string> = {
  Onboarding: "Onboarding",
  Login: "Logging In",
  Signup: "Creating Account",
  Browsing: "Browsing",
  Profile: "Editing Profile",
};

function QuickLinks() {
  const { regions } = useAllRegions();
  const shapeLinks = topShapes(regions, apps.map((a) => a.id)).map((t) => ({
    label: curie(t.term),
    to: `/screens?term=${encodeURIComponent(t.term)}`,
  }));
  const cols: { title: string; links: { label: string; to: string }[] }[] = [
    {
      title: "Categories",
      links: categories
        .slice(0, 5)
        .map((c) => ({ label: c.label, to: `/screens?cat=${c.key}` })),
    },
    {
      title: "Screens",
      // Only patterns that actually exist in the captured/tagged screenshots.
      links: screenPatternCounts().map((p) => ({
        label: p.tag,
        to: `/screens?pattern=${p.tag}`,
      })),
    },
    {
      title: "Flows",
      links: flowActionCounts().map((p) => ({
        label: FLOW_ACTION_LABELS[p.action] || p.action,
        to: `/flows?action=${p.action}`,
      })),
    },
    ...(shapeLinks.length ? [{ title: "Shapes", links: shapeLinks }] : []),
  ];
  return (
    <div className={cols.length > 3 ? "hidden gap-x-6 gap-y-8 md:grid md:grid-cols-4 md:gap-x-10" : "hidden gap-x-6 gap-y-8 md:grid md:grid-cols-3 md:gap-x-10"}>
      {cols.map((col) => (
        <div key={col.title}>
          <div className="mb-3 text-sm text-muted-foreground">{col.title}</div>
          <ul className="space-y-2">
            {col.links.map((l) => (
              <li key={l.label}>
                <Link
                  to={l.to}
                  className="text-lg font-semibold leading-tight hover:underline md:text-xl"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

// Machine-readable description of what this app can do, per the W3C
// Application Capability spec (https://dokieli.github.io/application-capability/).
// Follows the same RDFa idiom as reiseplan's footer: explicit ac:/odrl:/as:
// CURIE prefixes (no default vocab), rel= for IRI-valued relationships,
// property= for literals, and a dedicated #app fragment (distinct from the
// document itself) as the Application's resource.
const EX = "http://example.org#";
const OA = "http://www.w3.org/ns/oa#";
const SCHEMA = "http://schema.org/";
// Content-negotiated resource (api/shapes-gallery.ts, routed here via
// vercel.json): text/turtle (SHACL) by default, application/yaml (LinkML)
// when preferred — same shapes, same URI, different representation.
const SHAPES_DOC = "/shapes/gallery-shacl";

function Capability({
  id,
  origin,
  action,
  accept,
  resourceType,
  shapes,
  template,
  variable,
  mapsTo,
  children,
}: {
  id: string;
  origin: string;
  action: string;
  accept: string;
  resourceType?: { curie: string; href: string };
  shapes?: { label: string; fragment: string }[];
  template?: string;
  variable?: string;
  mapsTo?: string;
  children: ReactNode;
}) {
  return (
    <div rel="ac:capability">
      <dt about={`${origin}/#${id}`} property="dcterms:title" className="sr-only">
        {id}
      </dt>
      <dd
        id={id}
        resource={`${origin}/#${id}`}
        typeof="ac:Capability"
        className="rounded-lg border border-border p-2.5 leading-relaxed"
      >
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span>{children}</span>
          <span rel="ac:action" resource={action} title="ac:action" className="text-muted-foreground">
            {action}
          </span>
          <code property="ac:accept" title="ac:accept" className="text-muted-foreground">
            {accept}
          </code>
          {resourceType && (
            <a
              href={resourceType.href}
              rel="ac:resourceType"
              title="ac:resourceType"
              className="underline hover:text-foreground"
            >
              {resourceType.curie}
            </a>
          )}
          {shapes?.map((s) => (
            <a
              key={s.fragment}
              href={`${origin}${SHAPES_DOC}#${s.fragment}`}
              rel="ac:shape"
              title="ac:shape"
              className="underline hover:text-foreground"
            >
              {s.label}
            </a>
          ))}
        </div>
        {template && (
          <div rel="ac:invocation" className="mt-0.5">
            <dl
              resource={`${origin}/#invocation-${id}`}
              typeof="ac:UriTemplateInvocation"
              className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-muted-foreground"
            >
              <code property="ac:template" title="ac:template">
                {template}
              </code>
              <span rel="ac:mapping">
                <dl className="inline-flex items-baseline gap-x-1">
                  <code property="ac:variable" title="ac:variable">
                    {variable}
                  </code>
                  →
                  <span rel="ac:property" resource={mapsTo} title="ac:property">
                    {mapsTo}
                  </span>
                </dl>
              </span>
            </dl>
          </div>
        )}
      </dd>
    </div>
  );
}

function CapabilityFooter() {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const validatorUrl = `https://application-capability-validator.mpeters.dev/?url=${encodeURIComponent(origin)}`;
  return (
    <footer className="mt-16 border-t border-border pt-6 text-sm text-muted-foreground">
      {/* Machine-readable application capability description (RDFa) — kept in
          the DOM for discovery; the validator link below is the human entry point. */}
      <div
        className="hidden"
        resource={`${origin}/#app`}
        typeof="ac:Application"
        prefix="ac: https://www.w3.org/ns/ac# odrl: http://www.w3.org/ns/odrl/2/ as: https://www.w3.org/ns/activitystreams# ex: http://example.org# schema: http://schema.org/ oa: http://www.w3.org/ns/oa#"
      >
        <span property="as:name">Solid Gallery</span>
        <dl>
          <Capability
            id="capability-view"
            origin={origin}
            action="odrl:read"
            accept="text/html"
            template={`${origin}/app/{open}`}
            variable="open"
            mapsTo="ac:open"
          >
            capability-view
          </Capability>
          <Capability
            id="capability-search"
            origin={origin}
            action="odrl:read"
            accept="text/html"
            template={`${origin}/screens?q={search}`}
            variable="search"
            mapsTo="ac:search"
          >
            capability-search
          </Capability>
          <Capability
            id="capability-read-apps"
            origin={origin}
            action="odrl:read"
            accept="text/turtle"
            resourceType={{ curie: "ex:Software", href: `${EX}Software` }}
            shapes={[{ label: "AppAssetsShape", fragment: "AppAssetsShape" }]}
          >
            capability-read-apps
          </Capability>
          <Capability
            id="capability-read-screenshots"
            origin={origin}
            action="odrl:read"
            accept="text/turtle"
            resourceType={{ curie: "schema:ImageObject", href: `${SCHEMA}ImageObject` }}
            shapes={[{ label: "ImageObjectShape", fragment: "ImageObjectShape" }]}
          >
            capability-read-screenshots
          </Capability>
          <Capability
            id="capability-read-videos"
            origin={origin}
            action="odrl:read"
            accept="text/turtle"
            resourceType={{ curie: "schema:VideoObject", href: `${SCHEMA}VideoObject` }}
            shapes={[{ label: "VideoObjectShape", fragment: "VideoObjectShape" }]}
          >
            capability-read-videos
          </Capability>
          <Capability
            id="capability-read-flows"
            origin={origin}
            action="odrl:read"
            accept="text/turtle"
            resourceType={{ curie: "schema:ItemList", href: `${SCHEMA}ItemList` }}
            shapes={[
              { label: "FlowShape", fragment: "FlowShape" },
              { label: "ListItemShape", fragment: "ListItemShape" },
            ]}
          >
            capability-read-flows
          </Capability>
          <Capability
            id="capability-read-comments"
            origin={origin}
            action="odrl:read"
            accept="application/ld+json"
            resourceType={{ curie: "oa:Annotation", href: `${OA}Annotation` }}
            shapes={[{ label: "AnnotationShape", fragment: "AnnotationShape" }]}
          >
            capability-read-comments
          </Capability>
        </dl>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link to="/about" className="underline hover:text-foreground">
          About
        </Link>
        <a
          href={validatorUrl}
          target="_blank"
          rel="noopener"
          className="underline hover:text-foreground"
        >
          View Application Capabilities
        </a>
      </div>
    </footer>
  );
}

export function Discover() {
  const [tab, setTab] = useState<Tab>("Latest");
  const [cat, setCat] = useState("");
  const [status, setStatus] = useState("");
  const { device } = useDevice();
  const catLabel = categories.find((c) => c.key === cat)?.label;

  const sorted = useMemo(() => {
    // Only apps that have a screenshot for the selected viewport.
    const list = apps.filter(
      (a) =>
        appHasDevice(a.id, device) &&
        (!cat || a.categoryKey === cat) &&
        (!status || a.status === status)
    );
    if (tab === "Latest") {
      list.sort(
        (a, b) =>
          new Date(b.modified || 0).getTime() -
          new Date(a.modified || 0).getTime()
      );
    } else {
      list.sort((a, b) => (b.description.length || 0) - (a.description.length || 0));
    }
    // Updated and newly submitted apps rise above the normal listing. Then
    // quality tiers (real app UI → repository → docs → no screenshot) apply,
    // preserving the tab's ordering within each tier (stable sort).
    const now = Date.now();
    return list
      .map((a, idx) => ({ a, idx }))
      .sort(
        (x, y) =>
          homePriority(x.a, now) - homePriority(y.a, now) ||
          qualityRank(x.a.id) - qualityRank(y.a.id) ||
          x.idx - y.idx
      )
      .map((e) => e.a);
  }, [tab, device, cat, status]);

  useHead({
    description:
      "Discover Solid apps and services: browse real screenshots, onboarding and login flows, and find apps that store your data in your own Pod.",
    path: "/",
  });

  return (
    <div className="mx-auto max-w-[1400px] px-4 pb-8 md:px-8 md:py-8">
      <JsonLd
        data={[
          ...siteJsonLd(),
          itemListJsonLd(
            catLabel ? `${catLabel} — Solid apps` : "Solid apps",
            sorted,
            `${location.origin}/`
          ),
        ]}
      />
      <QuickLinks />

      <div className="mt-0 flex items-center justify-between border-b border-border md:mt-12">
        <div className="flex items-center gap-5">
          {TABS.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cn(
                "relative py-3 text-sm font-medium transition-colors",
                tab === t
                  ? "text-foreground after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-4">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                className={cn(
                  "flex items-center gap-2 text-sm hover:text-foreground",
                  status ? "text-foreground" : "text-muted-foreground"
                )}
              >
                {status ? `Maturity: ${status}` : "Maturity"}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => setStatus("")}>All maturity levels</DropdownMenuItem>
              {statuses.map((s) => (
                <DropdownMenuItem key={s.key} onClick={() => setStatus(s.key)}>
                  {s.label} <span className="ml-1 text-muted-foreground">({s.count})</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                className={cn(
                  "flex items-center gap-2 text-sm hover:text-foreground",
                  cat ? "text-foreground" : "text-muted-foreground"
                )}
              >
                <SlidersHorizontal className="h-4 w-4" />
                {catLabel ? `Filter: ${catLabel}` : "Filter"}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => setCat("")}>All categories</DropdownMenuItem>
              {categories.map((c) => (
                <DropdownMenuItem key={c.key} onClick={() => setCat(c.key)}>
                  {c.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div
        className={cn(
          "mt-6 grid gap-5",
          device === "desktop"
            ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
            : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        )}
      >
        {sorted.map((app, idx) => (
          <DiscoverCard key={app.id} app={app} priority={idx < 4} />
        ))}
      </div>

      <CapabilityFooter />
    </div>
  );
}
