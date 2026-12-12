/**
 * envdiff — comparison.
 *
 * A key that exists only in the before file is "removed", only in the after
 * file is "added", in both with a different value is "changed" and in both
 * with the same value is "unchanged".
 */

export function diffEnv(beforeValues, afterValues) {
  const keys = new Set([...beforeValues.keys(), ...afterValues.keys()]);
  const sorted = [...keys].sort();

  const entries = [];
  const summary = { added: 0, removed: 0, changed: 0, unchanged: 0 };

  for (const key of sorted) {
    const hasBefore = beforeValues.has(key);
    const hasAfter = afterValues.has(key);

    let status;
    if (hasBefore && hasAfter) {
      status = beforeValues.get(key) === afterValues.get(key) ? 'unchanged' : 'changed';
    } else if (hasAfter) {
      status = 'added';
    } else {
      status = 'removed';
    }

    summary[status] += 1;
    entries.push({
      key,
      status,
      before: hasBefore ? beforeValues.get(key) : null,
      after: hasAfter ? afterValues.get(key) : null
    });
  }

  return { entries, summary };
}

export function hasDifferences(diff) {
  return diff.summary.added > 0 || diff.summary.removed > 0 || diff.summary.changed > 0;
}
