export interface DistributionRow {
  categoryId: string | null;
  spent: number;
  count: number;
  percent: number;
  name: string;
  color: string;
}

export function groupSmallDistributionRows(rows: DistributionRow[], threshold = 3, otherLabel = 'Other'): DistributionRow[] {
  const kept = rows.filter((row) => row.percent >= threshold);
  const small = rows.filter((row) => row.percent < threshold);
  if (!small.length) return kept;
  return [...kept, {
    categoryId: null,
    spent: small.reduce((sum, row) => sum + row.spent, 0),
    count: small.reduce((sum, row) => sum + row.count, 0),
    percent: small.reduce((sum, row) => sum + row.percent, 0),
    name: otherLabel,
    color: 'var(--muted)',
  }];
}
