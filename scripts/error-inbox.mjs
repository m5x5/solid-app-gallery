// The gallery's error inbox: solid-gallery/errors/ in the admin pod, where the
// site POSTs one Turtle document per error (src/lib/error-reporting.ts).
//
//   node scripts/error-inbox.mjs setup   # create it, set and check who may do what
//   node scripts/error-inbox.mjs list    # the errors that arrived, grouped
//   node scripts/error-inbox.mjs clean   # what can go: documents without a report, local tests
//
// clean only shows them; with --yes it deletes them for good. --report <URL> adds
// one more report (repeatable).
//
// setup --reader <WebID> also lets that person read the reports (repeatable; each
// setup replaces the earlier rules, so name every reader).
//
// Signs in with the admin login from .env (--env <file> for another one), through
// a temporary access token that is deleted again at the end.
import { parseArgs } from "node:util";
import { webcrypto as crypto, randomUUID } from "node:crypto";
import { Parser, Store } from "n3";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { env: { type: "string" }, reader: { type: "string", multiple: true }, report: { type: "string", multiple: true }, yes: { type: "boolean" } } });
const command = positionals[0];
if (!["setup", "list", "clean"].includes(command)) {
  console.error("Usage: node scripts/error-inbox.mjs setup|list|clean [--env <file>] [--reader <WebID>] [--report <URL>] [--yes]");
  process.exit(1);
}
const readers = values.reader ?? [];
for (const id of readers)
  if (!URL.canParse(id) || !/^https:\/\/[^\s<>"{}|\\^`]+$/.test(id)) {
    console.error(`Not a WebID: ${id}`);
    process.exit(1);
  }
if (values.env) process.loadEnvFile(values.env);
const { POD } = await import("./lib-env.mjs");

const ADMIN_POD = process.env.VITE_ADMIN_POD || "https://pod.mpeters.dev/test/";
const INBOX = `${ADMIN_POD}solid-gallery/errors/`;
const OWNER = `${ADMIN_POD}profile/card#me`;
const SERVER = new URL("/", ADMIN_POD).href;

// Everyone may add to the folder. There is no acl:default for them, so the
// documents inside are the owner's alone.
const ACL = `@prefix acl: <http://www.w3.org/ns/auth/acl#>.
@prefix foaf: <http://xmlns.com/foaf/0.1/>.
<#owner> a acl:Authorization; acl:agent <${OWNER}>;
  acl:accessTo <./>; acl:default <./>; acl:mode acl:Read, acl:Write, acl:Control.
<#public> a acl:Authorization; acl:agentClass foaf:Agent;
  acl:accessTo <./>; acl:mode acl:Append.
${readers.length ? `<#readers> a acl:Authorization; acl:agent ${readers.map((id) => `<${id}>`).join(", ")};
  acl:accessTo <./>; acl:default <./>; acl:mode acl:Read.
` : ""}`;

async function json(what, url, init = {}) {
  const res = await fetch(url, { ...init, headers: { accept: "application/json", ...init.headers } });
  if (!res.ok) throw new Error(`${what}: HTTP ${res.status}`);
  return res.json();
}
// The JSON type only with a body: the server answers 500 to an empty "JSON" request.
const jsonBody = (data, headers) => ({
  method: "POST",
  body: JSON.stringify(data),
  headers: { ...headers, "content-type": "application/json" },
});

// Community Solid Server: account login → client credentials → DPoP-bound token.
async function signIn() {
  const start = await json("account page", `${SERVER}.account/`);
  const { authorization } = await json("login", start.controls.password.login, jsonBody({ email: POD.email, password: POD.password }));
  const account = { authorization: `CSS-Account-Token ${authorization}` };
  const { controls } = await json("account", `${SERVER}.account/`, { headers: account });
  const token = await json("access token", controls.account.clientCredentials, jsonBody({ name: `error-inbox-${randomUUID().slice(0, 8)}`, webId: OWNER }, account));
  const signOut = async () => {
    const res = await fetch(token.resource, { method: "DELETE", headers: account });
    if (!res.ok) console.error(`The temporary token could not be deleted (HTTP ${res.status}): ${token.resource}`);
  };
  try {
    const keys = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign"]);
    const { kty, crv, x, y } = await crypto.subtle.exportKey("jwk", keys.publicKey);
    const b64 = (v) => Buffer.from(typeof v === "string" ? v : JSON.stringify(v)).toString("base64url");
    const proof = async (htm, htu) => {
      const data = `${b64({ alg: "ES256", typ: "dpop+jwt", jwk: { kty, crv, x, y } })}.${b64({ htm, htu, jti: randomUUID(), iat: Math.floor(Date.now() / 1000) })}`;
      const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, keys.privateKey, Buffer.from(data));
      return `${data}.${Buffer.from(sig).toString("base64url")}`;
    };
    const oidc = await json("OIDC configuration", `${SERVER}.well-known/openid-configuration`);
    const basic = Buffer.from(`${encodeURIComponent(token.id)}:${encodeURIComponent(token.secret)}`).toString("base64");
    const { access_token } = await json("sign-in", oidc.token_endpoint, {
      method: "POST",
      headers: {
        authorization: `Basic ${basic}`,
        "content-type": "application/x-www-form-urlencoded",
        dpop: await proof("POST", oidc.token_endpoint),
      },
      body: "grant_type=client_credentials&scope=webid",
    });
    const authFetch = async (url, init = {}) =>
      fetch(url, {
        ...init,
        headers: { ...init.headers, authorization: `DPoP ${access_token}`, dpop: await proof(init.method ?? "GET", url) },
      });
    return { authFetch, signOut };
  } catch (err) {
    await signOut();
    throw err;
  }
}

async function setup(authFetch) {
  const there = await authFetch(INBOX, { method: "HEAD" });
  if (there.status === 404) {
    const made = await authFetch(INBOX, { method: "PUT", headers: { "content-type": "text/turtle" }, body: "" });
    if (!made.ok) throw new Error(`creating ${INBOX}: HTTP ${made.status}`);
  } else if (!there.ok) throw new Error(`${INBOX}: HTTP ${there.status}`);
  const acl = await authFetch(`${INBOX}.acl`, { method: "PUT", headers: { "content-type": "text/turtle" }, body: ACL });
  if (!acl.ok) throw new Error(`access rules: HTTP ${acl.status}`);

  // As a visitor without a login.
  const ttl = { "content-type": "text/turtle" };
  const posted = await fetch(INBOX, { method: "POST", headers: ttl, body: '<> <https://schema.org/headline> "Setup check".' });
  const doc = posted.headers.get("location");
  const checks = [["visitors can add a report", posted.status, posted.status === 201 && !!doc]];
  if (doc) {
    const denied = async (what, url, init) => {
      const { status } = await fetch(url, init);
      checks.push([`visitors ${what}`, status, status === 401 || status === 403]);
    };
    await denied("cannot list the inbox", INBOX);
    await denied("cannot read a report", doc);
    await denied("cannot overwrite a report", doc, { method: "PUT", headers: ttl, body: "" });
    await denied("cannot delete a report", doc, { method: "DELETE" });
    await denied("cannot read the access rules", `${INBOX}.acl`);
    const read = await authFetch(doc);
    checks.push(["the owner can read a report", read.status, read.ok]);
    await authFetch(doc, { method: "DELETE" });
  }
  for (const [what, status, ok] of checks) console.log(`${ok ? "ok  " : "FAIL"} ${what} (${status})`);
  if (checks.some(([, , ok]) => !ok)) throw new Error("the access rules don't do what they should");
  for (const id of readers) console.log(`ok   ${id} may read the reports`);
  console.log(`\n${INBOX} is ready.`);
}

async function list(authFetch) {
  const read = async (url) => {
    const res = await authFetch(url, { headers: { accept: "text/turtle" } });
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    return new Store(new Parser({ baseIRI: url }).parse(await res.text()));
  };
  const S = "https://schema.org/";
  const urls = (await read(INBOX)).getObjects(INBOX, "http://www.w3.org/ns/ldp#contains", null).map((o) => o.value);
  const groups = new Map();
  const events = new Set();
  for (let i = 0; i < urls.length; i += 8) {
    const batch = await Promise.all(
      // One broken document (anyone can post) must not hide the others.
      urls.slice(i, i + 8).map((u) => read(u).then((store) => [u, store], (err) => console.error(`skipped: ${err.message}`)))
    );
    for (const [url, store] of batch.filter(Boolean)) {
      const one = (p) => store.getObjects(url, p, null)[0]?.value ?? "";
      // A report the pod stored but answered with an error arrives twice.
      const id = /"event_id":"(\w+)"/.exec(one("http://www.w3.org/1999/02/22-rdf-syntax-ns#value"))?.[1] ?? url;
      if (events.has(id)) continue;
      events.add(id);
      const key = one(`${S}about`) || url;
      const found = groups.get(key) ?? [];
      found.push({
        url,
        at: one(`${S}dateCreated`),
        headline: one(`${S}headline`),
        where: `${one(`${S}keywords`)} · ${one(`${S}instrument`)} · ${one(`${S}softwareVersion`)}`,
        page: one("http://purl.org/dc/terms/source"),
      });
      groups.set(key, found);
    }
  }
  // Reports come from anyone: no control characters into the terminal.
  const clean = (s) => s.replace(/[\u0000-\u001f\u007f-\u009f]/g, " ");
  console.log(`${events.size} reports, ${groups.size} different errors`);
  for (const reports of groups.values()) {
    const last = reports.sort((a, b) => b.at.localeCompare(a.at))[0];
    console.log(`\n${reports.length}× ${clean(last.headline)}\n   last ${clean(last.at)} · ${clean(last.where)}\n   ${clean(last.page)}\n   ${last.url}`);
  }
}

async function clean(authFetch) {
  const get = async (url) => {
    const res = await authFetch(url, { headers: { accept: "text/turtle" } });
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    return { text: await res.text(), changed: Date.parse(res.headers.get("last-modified") ?? "") };
  };
  const oneLine = (s) => s.replace(/[\u0000-\u001f\u007f-\u009f]+/g, " ").trim().slice(0, 90);
  const S = "https://schema.org/";
  const urls = new Store(new Parser({ baseIRI: INBOX }).parse((await get(INBOX)).text))
    .getObjects(INBOX, "http://www.w3.org/ns/ldp#contains", null)
    .map((o) => o.value)
    .filter((u) => u.startsWith(INBOX) && !u.endsWith("/"));
  const named = new Set(values.report ?? []);
  for (const u of named) if (!urls.includes(u)) throw new Error(`not in the inbox: ${u}`);
  const go = [];
  for (const url of urls) {
    const { text, changed } = await get(url);
    let store = new Store();
    try {
      store = new Store(new Parser({ baseIRI: url }).parse(text));
    } catch {
      /* not Turtle: no report */
    }
    const one = (p) => store.getObjects(url, S + p, null)[0]?.value ?? "";
    const whole = one("headline") && one("dateCreated") && one("about");
    // One that is just arriving may still be empty.
    const settled = !(Date.now() - changed < 10 * 60_000);
    if (named.has(url)) go.push([url, "named", one("headline")]);
    else if (!whole && settled) go.push([url, "no report", one("headline") || text]);
    else if (whole && one("keywords") === "local") go.push([url, "local test", one("headline")]);
  }
  for (const [url, why, what] of go) console.log(`${why.padEnd(10)} ${url.slice(INBOX.length)}  ${oneLine(what) || "(empty)"}`);
  console.log(`\n${go.length} of ${urls.length} documents ${values.yes ? "to delete" : "would be deleted. Add --yes to delete them for good."}`);
  if (!values.yes) return;
  let gone = 0;
  for (const [url] of go) {
    const res = await authFetch(url, { method: "DELETE" });
    if (res.ok || res.status === 404) gone++;
    else console.error(`not deleted (HTTP ${res.status}): ${url}`);
  }
  console.log(`${gone} deleted, ${urls.length - gone} left.`);
  if (gone < go.length) throw new Error("some documents could not be deleted; run it again");
}

const { authFetch, signOut } = await signIn();
try {
  await ({ setup, list, clean })[command](authFetch);
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await signOut();
}
