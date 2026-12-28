import people from "@/data/library-people.json";

// The Solid Library (talks, chat and forum posts of the Solid community) has a
// profile per person. The two sites share no ID, so the pairs are kept here by
// hand: catalog author IRI → the library's person key. Matched by account
// handle or full name; people without a sure match are left out.
const LIBRARY = import.meta.env.VITE_LIBRARY_URL || "https://solid-library.mpeters.dev";
const KEYS = new Map(Object.entries(people));

export function libraryProfileUrl(authorId: string): string | undefined {
  const key = KEYS.get(authorId);
  return key && `${LIBRARY}/people/${encodeURIComponent(key)}`;
}
