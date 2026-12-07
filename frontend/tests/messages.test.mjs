// Every language must have the same texts (rule 10): a key missing in one
// file shows up in the interface as its raw name (e.g. "app.name").
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const dir = new URL("../messages/", import.meta.url);
const locales = readdirSync(dir)
  .filter((file) => file.endsWith(".json"))
  .map((file) => file.replace(/\.json$/, ""))
  .sort();
const REFERENCE = "pl";

/** Flattens messages into `{ "section.key": "text" }`. */
function flatten(value, prefix = "", out = {}) {
  for (const [key, child] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (child !== null && typeof child === "object") flatten(child, path, out);
    else out[path] = child;
  }
  return out;
}

const messages = Object.fromEntries(
  locales.map((locale) => [
    locale,
    flatten(JSON.parse(readFileSync(new URL(`${locale}.json`, dir), "utf8"))),
  ]),
);

/** Names of ICU arguments, e.g. `{field}` or `{count, plural, ...}`. */
function argumentsOf(text) {
  const names = new Set();
  for (const match of String(text).matchAll(/\{\s*([A-Za-z_][\w]*)\s*[,}]/g)) {
    names.add(match[1]);
  }
  return [...names].sort();
}

test("the reference language and at least one other exist", () => {
  assert.ok(locales.includes(REFERENCE), `missing ${REFERENCE}.json`);
  assert.ok(locales.length > 1);
});

for (const locale of locales.filter((l) => l !== REFERENCE)) {
  test(`${locale} has exactly the keys of ${REFERENCE}`, () => {
    const expected = Object.keys(messages[REFERENCE]);
    const actual = Object.keys(messages[locale]);
    const missing = expected.filter((key) => !(key in messages[locale]));
    const extra = actual.filter((key) => !(key in messages[REFERENCE]));
    assert.deepEqual({ missing, extra }, { missing: [], extra: [] });
  });

  test(`${locale} uses the same placeholders as ${REFERENCE}`, () => {
    const differing = Object.keys(messages[REFERENCE])
      .filter((key) => key in messages[locale])
      .filter(
        (key) =>
          argumentsOf(messages[REFERENCE][key]).join() !==
          argumentsOf(messages[locale][key]).join(),
      );
    assert.deepEqual(differing, []);
  });
}

test("no text is empty", () => {
  const empty = locales.flatMap((locale) =>
    Object.entries(messages[locale])
      .filter(([, text]) => typeof text !== "string" || text.trim() === "")
      .map(([key]) => `${locale}: ${key}`),
  );
  assert.deepEqual(empty, []);
});
