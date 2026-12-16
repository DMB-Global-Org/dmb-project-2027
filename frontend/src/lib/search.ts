/** Lower case without accents, so "lukasz" finds "Łukasz". */
const searchable = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/ł/g, "l");

/**
 * A test for the search box of a list: every word of the query must occur in
 * the joined fields. Null when the query is empty, that is when nothing is filtered.
 */
export function searchMatcher(query: string) {
  const words = searchable(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  return (fields: (string | null | undefined)[]) => {
    const text = searchable(fields.filter(Boolean).join(" "));
    return words.every((word) => text.includes(word));
  };
}
