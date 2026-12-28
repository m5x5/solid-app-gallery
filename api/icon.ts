// App icon resolver: GET /api/icon?url=<landing page or repo>
//
// Fetches the site's own HTML (server-side, size-capped) and picks its best
// icon — web-manifest icons (largest, ideally 192/512), apple-touch-icon,
// then the largest <link rel="icon">, then /favicon.ico. No third-party icon
// services (Google/DuckDuckGo) and no low-res 16px favicons when the site
// ships something better. GitHub repo URLs resolve to the owner's avatar (a
// proper square image) rather than GitHub's own favicon.
//
// The icon's bytes are served from here (same origin as the gallery) rather
// than redirected to: a redirect breaks on icons that are data: URIs (browsers
// refuse to follow a redirect to data:), on plain-http icons (mixed content on
// the https gallery), and on hosts that send Cross-Origin-Resource-Policy:
// same-origin. Candidates are tried in order until one is really an image.
// Cached at the edge for a day; a miss is a 404 so the client falls back to
// initials.
export const config = { runtime: "edge" };

const MAX_BYTES = 256 * 1024;
const MAX_ICON_BYTES = 512 * 1024;
const TIMEOUT_MS = 6000;

// Only public web addresses: neither the asked-for page nor anything it links
// or redirects to may point into a private network.
function allowed(url: string): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  const h = u.hostname.toLowerCase().replace(/\.$/, "");
  return (
    /^https?:$/.test(u.protocol) &&
    h.includes(".") &&
    !/(^|\.)(localhost|local|internal|localdomain)$/.test(h) &&
    !/^(0|10|127|169\.254|192\.168|172\.(1[6-9]|2\d|3[01])|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7]))\./.test(h)
  );
}

// fetch, with every redirect checked first.
async function safeFetch(url: string, init: RequestInit): Promise<Response> {
  let next = url;
  for (let i = 0; i < 6; i++) {
    if (!allowed(next)) throw new Error("address not allowed");
    const res = await fetch(next, { ...init, redirect: "manual" });
    const to = res.status >= 300 && res.status < 400 && res.headers.get("location");
    if (!to) return Object.defineProperty(res, "url", { value: next });
    next = new URL(to, next).href;
  }
  throw new Error("too many redirects");
}

async function fetchText(url: string, accept: string): Promise<{ text: string; url: string } | null> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await safeFetch(url, {
      headers: { Accept: accept, "User-Agent": "SolidGalleryIcon/1.0 (+/api/icon)" },
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    const reader = res.body?.getReader();
    if (!reader) return { text: await res.text(), url: res.url };
    const chunks: Uint8Array[] = [];
    let n = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done || !value) break;
      chunks.push(value);
      n += value.byteLength;
      if (n >= MAX_BYTES) break;
    }
    const out = new Uint8Array(n);
    let o = 0;
    for (const c of chunks) {
      out.set(c.subarray(0, Math.min(c.byteLength, n - o)), o);
      o += c.byteLength;
      if (o >= n) break;
    }
    return { text: new TextDecoder().decode(out), url: res.url };
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

// Largest declared size ("192x192" → 192; "any" → 1024).
function sizeOf(sizes?: string | null): number {
  if (!sizes) return 0;
  if (/any/i.test(sizes)) return 1024;
  return Math.max(0, ...sizes.split(/\s+/).map((s) => Number(s.split("x")[0]) || 0));
}

function attr(tag: string, name: string): string | undefined {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return m ? (m[1] ?? m[2] ?? m[3]) : undefined;
}

type Candidate = { href: string; size: number; weight: number };

// Icon URLs to try, best first.
async function resolve(pageUrl: URL): Promise<string[]> {
  // GitHub / GitLab repos: the owner's avatar is the sensible "app icon".
  if (/^(www\.)?github\.com$/.test(pageUrl.hostname)) {
    const owner = pageUrl.pathname.split("/").filter(Boolean)[0];
    if (owner) return [`https://github.com/${owner}.png?size=256`];
  }

  const page = await fetchText(pageUrl.href, "text/html,application/xhtml+xml");
  if (!page) return [];
  const base = new URL(page.url);
  const abs = (h: string) => {
    try {
      return new URL(h, base).href;
    } catch {
      return null;
    }
  };
  const cands: Candidate[] = [];

  // <link rel="…icon…"> variants
  for (const m of page.text.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0];
    const rel = (attr(tag, "rel") || "").toLowerCase();
    const href = attr(tag, "href");
    if (!href) continue;
    if (/apple-touch-icon/.test(rel)) {
      const u = abs(href);
      if (u) cands.push({ href: u, size: sizeOf(attr(tag, "sizes")) || 180, weight: 3 });
    } else if (/(^|\s)icon(\s|$)|shortcut icon/.test(rel)) {
      const u = abs(href);
      if (u) {
        // sizes="any" on a raster icon is usually a multi-size .ico of small
        // favicons, so it only counts as large for SVG.
        const sizes = attr(tag, "sizes");
        const size = sizes && /any/i.test(sizes) ? 0 : sizeOf(sizes);
        const svg = /\.svg(\?|$)/i.test(href) || /svg/i.test(attr(tag, "type") || "");
        cands.push({ href: u, size: svg ? 512 : size || 32, weight: 2 });
      }
    } else if (/manifest/.test(rel)) {
      const u = abs(href);
      if (u) {
        const man = await fetchText(u, "application/manifest+json,application/json");
        if (man) {
          try {
            const j = JSON.parse(man.text);
            const mbase = new URL(man.url);
            for (const ic of j.icons || []) {
              if (!ic?.src) continue;
              const purpose = String(ic.purpose || "any");
              if (/monochrome/.test(purpose) && !/any/.test(purpose)) continue;
              const iu = new URL(ic.src, mbase).href;
              cands.push({ href: iu, size: sizeOf(ic.sizes) || 192, weight: 4 });
            }
          } catch {
            /* bad manifest */
          }
        }
      }
    }
  }

  // Prefer big raster/SVG icons; among equals prefer manifest > apple-touch > link icon.
  // Icons of at least 96px first (best first), then the small ones, then
  // /favicon.ico as the last resort.
  cands.sort((a, b) => b.size - a.size || b.weight - a.weight);
  const ordered = [...cands.filter((c) => c.size >= 96), ...cands.filter((c) => c.size < 96)].map((c) => c.href);
  ordered.push(`${base.origin}/favicon.ico`);
  // A handful is plenty; each miss costs a fetch.
  return [...new Set(ordered)].slice(0, 6);
}

type Icon = { body: Uint8Array; type: string };

// Sniff the common icon formats, for hosts that send no or a wrong type.
function sniff(b: Uint8Array): string | null {
  const hex = (n: number) => Array.from(b.subarray(0, n), (x) => x.toString(16).padStart(2, "0")).join("");
  if (hex(8) === "89504e470d0a1a0a") return "image/png";
  if (hex(3) === "ffd8ff") return "image/jpeg";
  if (hex(4) === "47494638") return "image/gif";
  if (hex(4) === "00000100") return "image/x-icon";
  if (hex(4) === "52494646" && new TextDecoder().decode(b.subarray(8, 12)) === "WEBP") return "image/webp";
  if (/^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(new TextDecoder().decode(b.subarray(0, 1024))))
    return "image/svg+xml";
  return null;
}

function decodeDataUri(uri: string): Icon | null {
  const m = uri.match(/^data:([^,;]*)((?:;[^,;]*)*?)(;base64)?,(.*)$/is);
  if (!m) return null;
  try {
    const body = m[3]
      ? Uint8Array.from(atob(m[4]), (c) => c.charCodeAt(0))
      : new TextEncoder().encode(decodeURIComponent(m[4]));
    const type = sniff(body) || (m[1] || "").toLowerCase();
    return /^image\//.test(type) && body.byteLength <= MAX_ICON_BYTES ? { body, type } : null;
  } catch {
    return null;
  }
}

// Download one candidate; null unless it is a real image within the size cap.
async function fetchIcon(url: string): Promise<Icon | null> {
  if (url.startsWith("data:")) return decodeDataUri(url);
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await safeFetch(url, {
      headers: { Accept: "image/*", "User-Agent": "SolidGalleryIcon/1.0 (+/api/icon)" },
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    const declared = Number(res.headers.get("content-length") || 0);
    if (declared > MAX_ICON_BYTES) return null;
    const body = new Uint8Array(await res.arrayBuffer());
    if (!body.byteLength || body.byteLength > MAX_ICON_BYTES) return null;
    const ct = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    const type = sniff(body) || (/^image\//.test(ct) ? ct : null);
    return type ? { body, type } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

export default async function handler(req: Request): Promise<Response> {
  const raw = new URL(req.url).searchParams.get("url") || "";
  let u: URL | null = null;
  try {
    u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    u = null;
  }
  if (!u || !allowed(u.href))
    return new Response("bad url", { status: 400 });

  const cache = "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800";
  for (const candidate of await resolve(u)) {
    const icon = await fetchIcon(candidate);
    if (!icon) continue;
    return new Response(icon.body, {
      status: 200,
      headers: {
        "Content-Type": icon.type,
        "Cache-Control": cache,
        "X-Content-Type-Options": "nosniff",
        // The bytes are third-party; an SVG opened directly must not run script
        // on the gallery's origin.
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      },
    });
  }
  return new Response("no icon", { status: 404, headers: { "Cache-Control": cache } });
}
