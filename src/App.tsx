import { Outlet, NavLink, useLocation, type RouteObject } from "react-router-dom";
import { TopNav } from "@/components/TopNav";
import { Discover } from "@/pages/Discover";
import { Screens } from "@/pages/Screens";
import { Flows } from "@/pages/Flows";
import { Submit } from "@/pages/Submit";
import { AppDetail } from "@/pages/AppDetail";
import { AuthorDetail } from "@/pages/AuthorDetail";
import { Technology } from "@/pages/Technology";
import { Basics } from "@/pages/Basics";
import { DataUse } from "@/pages/DataUse";
import { AppTests } from "@/pages/AppTests";
import { Participation } from "@/pages/Participation";
import { Bookmarks } from "@/pages/Bookmarks";
import { Inbox } from "@/pages/Inbox";
import { ScreenDetail } from "@/pages/ScreenDetail";
import { Review } from "@/pages/Review";
import { About } from "@/pages/About";
import { DataSource } from "@/pages/DataSource";
import { useSolid } from "@/lib/solid-context";
import { lazy, Suspense, useEffect, useState } from "react";
import { useDevice, type Device } from "@/lib/device-context";
import { subscribeCatalog } from "@/lib/apps";
import { usePendingSubmissionFlush } from "@/lib/use-pending-flush";
import { Smartphone, Monitor } from "lucide-react";
import { cn } from "@/lib/utils";
import { AppErrorBoundary } from "@/components/ErrorBoundary";

// Without the form, for example after a lost connection, the gallery still works.
const Feedback = lazy(() => import("@/components/Feedback").catch(() => ({ default: () => <></> })));

const SUBNAV = [
  { to: "/", label: "Discover", end: true },
  { to: "/screens", label: "Screens" },
  { to: "/flows", label: "Flows" },
  { to: "/data-use", label: "Data use", note: "Experimental" },
  { to: "/tests", label: "App tests", note: "Experimental" },
  { to: "/technology", label: "Technology", note: "Experimental" },
  { to: "/participation", label: "Participation" },
];

// Routes whose screenshots are actually split by device (Discover, Screens,
// and an author's screenshot grid) — everywhere else the toggle would be a
// no-op, so it's hidden there instead of sitting around doing nothing.
function deviceToggleApplies(pathname: string): boolean {
  return pathname === "/" || pathname === "/screens" || pathname.startsWith("/author/");
}

function SubNav() {
  const { isAdmin } = useSolid();
  const { pathname } = useLocation();
  const items = isAdmin
    ? [...SUBNAV, { to: "/review", label: "Review" }]
    : SUBNAV;
  return (
    <div className="border-b border-border">
      <div className="mx-auto flex max-w-[1400px] items-center gap-6 overflow-x-auto px-4 md:px-8">
        {items.map((s) => (
          <NavLink
            key={s.to}
            to={s.to}
            end={(s as { end?: boolean }).end}
            className={({ isActive }) =>
              cn(
                // The ring goes around the word: the row scrolls sideways and would cut off one around the whole link.
                "group relative shrink-0 py-3 text-sm font-medium outline-none transition-colors",
                isActive
                  ? "text-foreground after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )
            }
          >
            <span className="-mx-2 block rounded-md px-2 group-focus-visible:ring-2 group-focus-visible:ring-ring">
              {s.label}
              {"note" in s && <span className="ml-1.5 hidden rounded-full border border-border px-1.5 py-px text-[11px] text-muted-foreground lg:inline">{s.note as string}</span>}
            </span>
          </NavLink>
        ))}
        {deviceToggleApplies(pathname) && <DeviceToggle />}
      </div>
    </div>
  );
}

// Global Mobile/Desktop switch — chooses which screenshots the gallery grids show.
function DeviceToggle() {
  const { device, setDevice } = useDevice();
  const opts: { key: Device; Icon: typeof Smartphone; label: string }[] = [
    { key: "mobile", Icon: Smartphone, label: "Mobile" },
    { key: "desktop", Icon: Monitor, label: "Desktop" },
  ];
  return (
    <div className="ml-auto flex shrink-0 items-center gap-1 rounded-full bg-secondary p-1">
      {opts.map(({ key, Icon, label }) => (
        <button
          key={key}
          onClick={() => setDevice(key)}
          aria-label={label}
          aria-pressed={device === key}
          title={label}
          className={cn(
            "flex h-7 w-8 items-center justify-center rounded-full transition-colors",
            device === key
              ? "bg-background text-foreground shadow"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <Icon className="h-4 w-4" />
        </button>
      ))}
    </div>
  );
}

// The page routes, mounted as data routes under the App layout (main.tsx),
// so router features like <Link viewTransition> work from inside pages.
export const routes: RouteObject[] = [
  { path: "/", element: <Discover /> },
  { path: "/screens", element: <Screens /> },
  { path: "/flows", element: <Flows /> },
  { path: "/data-use", element: <DataUse /> },
  { path: "/tests", element: <AppTests /> },
  { path: "/technology", element: <Technology /> },
  { path: "/basics", element: <Basics /> },
  { path: "/participation", element: <Participation /> },
  { path: "/submit", element: <Submit /> },
  { path: "/bookmarks", element: <Bookmarks /> },
  { path: "/inbox", element: <Inbox /> },
  { path: "/review", element: <Review /> },
  { path: "/about", element: <About /> },
  { path: "/data", element: <DataSource /> },
  { path: "/app/:id", element: <AppDetail /> },
  { path: "/author/:id", element: <AuthorDetail /> },
  { path: "/screen/:id", element: <ScreenDetail /> },
];

export default function App() {
  // Flush submissions made while logged out as soon as a session exists.
  usePendingSubmissionFlush();
  // Bump on every in-app catalog reload; keying <main> remounts the current
  // page so it re-reads the (module-level) catalog lists.
  const [catalogVersion, setCatalogVersion] = useState(0);
  useEffect(() => subscribeCatalog(() => setCatalogVersion((v) => v + 1)), []);
  return (
    <div className="min-h-screen bg-background">
      <TopNav />
      <SubNav />
      <main key={catalogVersion}>
        {/* A crashing page keeps the nav usable and recovers on navigation. */}
        <AppErrorBoundary>
          <Outlet />
        </AppErrorBoundary>
      </main>
      <Suspense fallback={null}>
        <Feedback />
      </Suspense>
    </div>
  );
}
