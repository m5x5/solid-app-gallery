import { Parser, Store } from "n3";

// Submissions come from strangers and end up in the one file that holds every
// app. Each value is checked before it is written, and the finished file is
// checked again: what was there must still be there.

const IRI_UNSAFE = /[\u0000-\u0020<>"{}|\\^`]/;

/** An http(s) address that is safe between < and >; throws with a reason a moderator understands. */
export function webAddress(value: string, what: string): string {
  const v = value.trim();
  let url: URL;
  try {
    url = new URL(v);
  } catch {
    throw new Error(`${what} is not a web address: ${v.slice(0, 120)}`);
  }
  if (!/^https?:$/.test(url.protocol)) throw new Error(`${what} must start with http:// or https://`);
  // As written, so that WebIDs still compare equal.
  if (IRI_UNSAFE.test(v)) throw new Error(`${what} contains characters that are not allowed in an address: ${v.slice(0, 120)}`);
  return v;
}

/** The id of an app record: one the gallery minted, or a UUID. */
export function recordId(id: string): string {
  if (!/^(urn:uuid:[0-9a-f-]{36}|https:\/\/[^\s<>"{}|\\^`]+)$/i.test(id) || /#screenshot-\d+$/.test(id))
    throw new Error(`Not a valid app id: ${id.slice(0, 120)}`);
  return id;
}

/** The last part of a term, such as PersonalProductivityApp in con:PersonalProductivityApp. */
export function termName(value: string, what: string): string {
  if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(value)) throw new Error(`${what} is not one of the known values: ${value.slice(0, 60)}`);
  return value;
}

/** An xsd:dateTime; anything else becomes the current time. */
export function dateTime(value?: string): string {
  const d = value ? new Date(value) : new Date();
  return (isNaN(d.getTime()) ? new Date() : d).toISOString();
}

/** A string between double quotes in Turtle. */
export function ttlEscape(s: string): string {
  return s
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "");
}

/**
 * The catalog with `lines` added. Refuses when the result can't be read, loses
 * a statement, or says something about anything but `subjects`.
 */
export function withAppended(ttl: string, lines: string, baseIRI: string, subjects: string[]): string {
  const next = `${ttl}\n${lines}\n`;
  let after: Store;
  try {
    after = new Store(new Parser({ baseIRI }).parse(next));
  } catch (e) {
    throw new Error(`The catalog was left as it is, because the new entry can't be read (${(e as Error).message})`);
  }
  // Blank nodes get new names on every read, so only their number is compared.
  const before = new Store(new Parser({ baseIRI }).parse(ttl));
  const named = (s: Store) => s.getQuads(null, null, null, null).filter((q) => q.subject.termType !== "BlankNode" && q.object.termType !== "BlankNode");
  for (const q of named(before)) if (!after.has(q)) throw new Error("The catalog was left as it is, because an existing entry would be lost");
  for (const q of named(after))
    if (!before.has(q) && !subjects.includes(q.subject.value))
      throw new Error(`The catalog was left as it is, because the new entry would also change ${q.subject.value}`);
  return next;
}

/** The submitter has no part in the record that the submission would replace. */
export class NotTheirApp extends Error {}
