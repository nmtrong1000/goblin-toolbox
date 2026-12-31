/* A change that rounds to 0% counts as the same size. */
export type SizeComparison = ReturnType<typeof compareSizes>;

export function compareSizes(before: number, after: number, locale: string) {
  const change = Math.round(((after - before) / before) * 100) / 100;
  const kind = change < 0 ? 'smaller' : change > 0 ? 'larger' : 'same';
  const percent = new Intl.NumberFormat(locale, { style: 'percent' }).format(Math.abs(change));
  return { kind, percent } as const;
}
