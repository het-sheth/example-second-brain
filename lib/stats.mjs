// Pure telemetry metric functions for the brain health snapshot. No I/O, no deps.
// Input: array of records — { key, topic, repoRel, status, outLinks: string[], addedDate: string|null }.

export const STATUS_VALUES = ['draft', 'stable', 'deprecated'];

export function computeMaturity(records, { statusValues = STATUS_VALUES, statusDefault = 'stable' } = {}) {
  const byStatus = Object.fromEntries([...statusValues, 'unknown'].map((k) => [k, 0]));
  for (const r of records) {
    // v0.2: ABSENT status means the configured default (stock vocabulary: stable) — a direct
    // lib consumer must not have to apply the default itself. A null statusDefault means a
    // vocabulary with no silent default, so absent counts as unknown. An explicit `status:`
    // with no value (YAML null) is malformed, not absent, so it also counts as unknown.
    const s = r.status === undefined
      ? (statusDefault ?? 'unknown')
      : statusValues.includes(r.status) ? r.status : 'unknown';
    byStatus[s] += 1;
  }
  return { total: records.length, byStatus };
}

// Map<key, inboundCount> counting only links whose target is an existing concept,
// each source counted at most once per target.
export function buildBacklinkCounts(records) {
  const keys = new Set(records.map((r) => r.key));
  const counts = new Map([...keys].map((k) => [k, 0]));
  for (const r of records) {
    const seen = new Set();
    for (const t of r.outLinks) {
      if (t === r.key || seen.has(t) || !keys.has(t)) continue;
      seen.add(t);
      counts.set(t, counts.get(t) + 1);
    }
  }
  return counts;
}

export function computeConnectivity(records) {
  const keys = new Set(records.map((r) => r.key));
  const inbound = buildBacklinkCounts(records);
  const orphans = [];
  const deadends = [];
  let linkTotal = 0;
  for (const r of records) {
    const out = new Set(r.outLinks.filter((t) => t !== r.key && keys.has(t)));
    linkTotal += out.size;
    if (out.size === 0) deadends.push(r.key);
    if (inbound.get(r.key) === 0) orphans.push(r.key);
  }
  const linkDensity = records.length ? linkTotal / records.length : 0;
  return {
    total: records.length,
    orphans: orphans.sort(),
    deadends: deadends.sort(),
    linkDensity: Number(linkDensity.toFixed(2)),
  };
}

export function computeGrowth(records, { bulkThreshold = 5 } = {}) {
  const dated = records.filter((r) => r.addedDate);
  const dateCounts = new Map();
  const topicCounts = new Map();
  for (const r of dated) {
    dateCounts.set(r.addedDate, (dateCounts.get(r.addedDate) || 0) + 1);
    topicCounts.set(r.topic, (topicCounts.get(r.topic) || 0) + 1);
  }
  const byDate = [...dateCounts.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, count]) => ({ date, count, bulk: count >= bulkThreshold }));
  const byTopic = Object.fromEntries([...topicCounts.entries()].sort((a, b) => b[1] - a[1]));
  return { total: dated.length, undated: records.length - dated.length, byDate, byTopic };
}

// Count problems from `node check.mjs` output. On failure the check prints an
// "OKF check problems:" block to stderr (one problem per following line) and exits 1; on
// success it prints "check ok: N concepts, 0 problems". Pass stdout+stderr combined.
export function parseCheckProblems(text) {
  const idx = text.indexOf('OKF check problems:');
  if (idx !== -1) {
    return text.slice(idx).split('\n').slice(1).filter((l) => l.trim()).length;
  }
  const m = /(\d+) problems?/.exec(text);
  return m ? Number(m[1]) : 0;
}

// Compare filesystem orphan count with Obsidian's; return a divergence note or null.
// Filesystem is authoritative — this never changes a number, only reports disagreement.
export function reconcileOrphans(fsCount, obsCount) {
  if (!Number.isFinite(obsCount) || fsCount === obsCount) return null;
  return `orphans fs=${fsCount} obsidian=${obsCount} (filesystem authoritative)`;
}
