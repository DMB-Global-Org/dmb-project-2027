/** What the structure view needs from an entry of the flat list in tree order. */
export type TreeEntry = { depth: number; account: { id: string } };

const hasChildren = (structure: readonly TreeEntry[], index: number) =>
  (structure[index + 1]?.depth ?? 0) > structure[index].depth;

/**
 * The view shows one level at a time: the focused person on top and their front
 * line below. Without a focus, a single tree is focused on its top, which then
 * cannot be closed; several trees show their tops, collapsed. `path` leads from
 * the top of the tree down to the focused person. A focus that is not in the
 * structure, or has nobody below, counts as none.
 */
export function structureView<T extends TreeEntry>(
  structure: readonly T[],
  focusId: string | null,
) {
  // A detached Platinum is listed twice: only the root of their own tree has
  // people below.
  const top = Math.min(...structure.map((entry) => entry.depth));
  const single = structure.filter((entry) => entry.depth === top).length === 1;
  let focus = structure.findIndex(
    (entry, index) =>
      entry.account.id === focusId && hasChildren(structure, index),
  );
  if (focus === -1 && single && hasChildren(structure, 0)) focus = 0;
  const row = (index: number, level: number) => ({
    entry: structure[index],
    level,
    hasChildren: hasChildren(structure, index),
  });

  if (focus === -1) {
    return {
      path: [] as T[],
      rows: structure.flatMap((entry, index) =>
        entry.depth === top ? [row(index, 0)] : [],
      ),
    };
  }

  const { depth } = structure[focus];
  const rows = [row(focus, 0)];
  // The only tree has no list of tops to go back to.
  if (single && depth === top) rows[0].hasChildren = false;
  for (let i = focus + 1; structure[i] && structure[i].depth > depth; i++) {
    if (structure[i].depth === depth + 1) rows.push(row(i, 1));
  }

  const path = [structure[focus]];
  for (let i = focus - 1; i >= 0; i--) {
    if (structure[i].depth < path[0].depth) path.unshift(structure[i]);
  }
  return { path, rows };
}
