/** Order-preserving ddmin. Only unanimous matching assertion failures shrink
 * the candidate. A passing seed can mask a failing subsequence via cleanup. */
export function search(seed, check, limit = 80, onAccept = () => {}) {
  const observations = [];
  const cache = new Map();
  const indexes = new Map();
  const accepted = [];
  // Append-only record of sets that stayed an exact failure. Never alters decisions.
  const accept = factors => {
    const probe = indexes.get(JSON.stringify(factors)) + 1;
    accepted.push({ factors, probe });
    onAccept([...factors], probe);
  };
  function probe(factors) {
    const key = JSON.stringify(factors);
    if (cache.has(key)) return cache.get(key);
    if (cache.size >= limit) return 'budget';
    const report = check(factors);
    observations.push({ factors, ...report });
    cache.set(key, report.verdict);
    indexes.set(key, observations.length - 1);
    return report.verdict;
  }
  const finish = (status, retained = null) => ({ status, retained, observations, accepted });
  const initial = probe(seed);
  if (initial === 'pass') return finish('seed-did-not-reproduce');
  if (initial !== 'fail') return finish('inconclusive');
  accept(seed);
  if (!seed.length) return finish('candidate', []);
  const empty = probe([]);
  if (empty === 'budget') return finish('inconclusive');
  if (empty === 'fail') { accept([]); return finish('candidate', []); }

  let current = seed;
  let n = 2;
  while (current.length > 1) {
    let reduced = false;
    for (let i = 0; i < n && !reduced; i++) {
      const start = Math.floor(i * current.length / n);
      const end = Math.floor((i + 1) * current.length / n);
      const chunk = current.slice(start, end);
      const rest = current.slice(0, start).concat(current.slice(end));
      for (const part of [chunk, rest]) {
        const result = probe(part);
        if (result === 'budget') return finish('inconclusive');
        if (result === 'fail') {
          current = part;
          accept(part);
          n = Math.min(current.length, Math.max(2, n - 1));
          reduced = true;
          break;
        }
      }
    }
    if (!reduced) {
      if (n >= current.length) break;
      n = Math.min(current.length, n * 2);
    }
  }
  return finish('candidate', current);
}
