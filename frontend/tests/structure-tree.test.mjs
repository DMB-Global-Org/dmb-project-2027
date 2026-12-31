import assert from "node:assert/strict";
import { test } from "node:test";
import { structureView } from "../src/lib/structure-tree.ts";

const entry = (id, depth) => ({ depth, account: { id } });
/** me > (anna > (ola > ula), piotr) */
const tree = [
  entry("me", 0),
  entry("anna", 1),
  entry("ola", 2),
  entry("ula", 3),
  entry("piotr", 1),
];
const shown = (view) => ({
  path: view.path.map((e) => e.account.id),
  rows: view.rows.map((r) => [r.entry.account.id, r.level, r.hasChildren]),
});

test("starts with the front line open, the own account not closable", () => {
  for (const focus of [null, "me", "nobody", "piotr"]) {
    assert.deepEqual(shown(structureView(tree, focus)), {
      path: ["me"],
      rows: [
        ["me", 0, false],
        ["anna", 1, true],
        ["piotr", 1, false],
      ],
    });
  }
});

test("shows the focused person and their front line only", () => {
  assert.deepEqual(shown(structureView(tree, "ola")), {
    path: ["me", "anna", "ola"],
    rows: [
      ["ola", 0, true],
      ["ula", 1, false],
    ],
  });
});

test("focuses the own tree of a detached Platinum, not the marker", () => {
  const forest = [
    entry("admin", 0),
    entry("plat", 1),
    entry("plat", 0),
    entry("kid", 1),
  ];
  assert.deepEqual(shown(structureView(forest, "plat")), {
    path: ["plat"],
    rows: [
      ["plat", 0, true],
      ["kid", 1, false],
    ],
  });
  assert.deepEqual(shown(structureView(forest, null)), {
    path: [],
    rows: [
      ["admin", 0, true],
      ["plat", 0, true],
    ],
  });
});

test("focuses a single account with nobody below", () => {
  assert.deepEqual(shown(structureView([entry("me", 0)], null)), {
    path: ["me"],
    rows: [["me", 0, false]],
  });
});

test("handles an empty structure", () => {
  assert.deepEqual(shown(structureView([], null)), { path: [], rows: [] });
});
