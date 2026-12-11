import type { PayrollRun } from "./types";

export function sortRunsNewestFirst(runs: PayrollRun[]): PayrollRun[] {
  return [...runs].sort((a, b) => {
    if (a.year !== b.year) return b.year - a.year;
    if (a.month !== b.month) return b.month - a.month;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}
