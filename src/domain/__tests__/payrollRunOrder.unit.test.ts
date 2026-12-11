import { describe, it, expect } from "vitest";
import { sortRunsNewestFirst } from "@/domain/payrollRunOrder";
import type { PayrollRun } from "@/domain/types";

function run(id: string, month: number, year: number, createdAt = "2026-01-01T00:00:00Z"): PayrollRun {
  return { id, companyId: "c1", month, year, status: "DRAFT", createdAt };
}

describe("sortRunsNewestFirst", () => {
  it("orders by payroll period, not by creation order", () => {
    const runs = [run("mar-26", 3, 2026), run("dec-25", 12, 2025), run("jan-27", 1, 2027), run("nov-26", 11, 2026)];

    expect(sortRunsNewestFirst(runs).map((r) => r.id)).toEqual(["jan-27", "nov-26", "mar-26", "dec-25"]);
  });

  it("breaks a same-period tie by most recently created", () => {
    const runs = [run("older", 3, 2026, "2026-03-01T00:00:00Z"), run("newer", 3, 2026, "2026-03-05T00:00:00Z")];

    expect(sortRunsNewestFirst(runs).map((r) => r.id)).toEqual(["newer", "older"]);
  });

  it("does not mutate the input", () => {
    const runs = [run("a", 1, 2026), run("b", 2, 2026)];

    sortRunsNewestFirst(runs);

    expect(runs.map((r) => r.id)).toEqual(["a", "b"]);
  });
});
