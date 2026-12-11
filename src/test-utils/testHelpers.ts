import { defaultStatutoryConfig, perkesoTable } from "@/domain/seedData";
import { calculatePayroll } from "@/domain/payrollEngine";
import { SKBBK_PERIOD } from "./testFactories";
import type { Employee, StatutoryConfig, PerkesoWageBand } from "@/domain/types";

/**
 * Quick payroll calculation helper for tests
 */
export function quickPayroll(
  employee: Employee,
  extras: { overtime?: number; bonus?: number; commissions?: number } = {},
  config: StatutoryConfig = defaultStatutoryConfig,
  table: PerkesoWageBand[] = perkesoTable
) {
  return calculatePayroll({ employee, period: SKBBK_PERIOD, ...extras }, config, table);
}

/**
 * Assert that a number is close to expected (for floating point)
 */
export function expectClose(actual: number, expected: number, tolerance = 0.01) {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance);
}

/**
 * Format RM currency like the app does
 */
export function formatRM(n: number): string {
  return `RM ${n.toLocaleString("en-MY", { minimumFractionDigits: 2 })}`;
}

/**
 * Generate a range of salary test cases
 */
export function salaryTestCases(): { label: string; salary: number; allowances: number }[] {
  return [
    { label: "Minimum wage", salary: 1500, allowances: 0 },
    { label: "Low salary", salary: 2000, allowances: 200 },
    { label: "Medium salary", salary: 3500, allowances: 500 },
    { label: "Threshold salary", salary: 5000, allowances: 0 },
    { label: "Above threshold", salary: 6000, allowances: 800 },
    { label: "High salary", salary: 10000, allowances: 1500 },
    { label: "Very high salary", salary: 20000, allowances: 3000 },
    { label: "Zero allowances", salary: 3000, allowances: 0 },
  ];
}
