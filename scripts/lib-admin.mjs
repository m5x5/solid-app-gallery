// Signs in to the admin pod for the scripts beside this file: a temporary access
// token for the account in .env, deleted again by signOut().
import { webcrypto as crypto, randomUUID } from "node:crypto";
import { POD } from "./lib-env.mjs";

export const ADMIN_POD = process.env.VITE_ADMIN_POD || "https://pod.mpeters.dev/test/";
export const OWNER = `${ADMIN_POD}profile/card#me`;
const SERVER = new URL("/", ADMIN_POD).href;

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
export async function signIn(name) {
  const start = await json("account page", `${SERVER}.account/`);
  const { authorization } = await json("login", start.controls.password.login, jsonBody({ email: POD.email, password: POD.password }));
  const account = { authorization: `CSS-Account-Token ${authorization}` };
  const { controls } = await json("account", `${SERVER}.account/`, { headers: account });
  const token = await json("access token", controls.account.clientCredentials, jsonBody({ name: `${name}-${randomUUID().slice(0, 8)}`, webId: OWNER }, account));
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
