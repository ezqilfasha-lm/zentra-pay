export function payTrendLabel(current: number, previous: number, previousMonthName: string): string | undefined {
  if (current <= 0 || previous <= 0) return undefined;
  const change = (((current - previous) / previous) * 100).toFixed(1);
  if (Number(change) === 0) return `About the same as ${previousMonthName}`;
  return `${change.replace("-", "")}% ${current > previous ? "more" : "less"} than ${previousMonthName}`;
}
