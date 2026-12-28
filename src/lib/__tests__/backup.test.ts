import { describe, expect, it } from "vitest";
import { backupFileName, backupProblem } from "../../../supabase/functions/_shared/backup";

const backup = { company_id: "a", company_name: "Clinic A", employees: [], payroll_runs: [], payslips: [] };

describe("backupProblem", () => {
  it("accepts a backup of the open company", () => {
    expect(backupProblem(backup, "a")).toBeNull();
  });

  it.each([
    ["another company", backup, "b", "belongs to Clinic A"],
    ["a backup without a company", { ...backup, company_id: undefined }, "a", "too old to restore"],
    ["a missing list", { ...backup, payslips: undefined }, "a", "Invalid backup file format"],
    ["an empty file", null, "a", "Invalid backup file format"],
    ["no open company", backup, null, "Select a company first"],
  ])("refuses %s", (_label, data, companyId, message) => {
    expect(backupProblem(data, companyId)).toContain(message);
  });
});

describe("backupFileName", () => {
  it("names the company and stays safe as a storage path", () => {
    expect(backupFileName("Klinik A/B & Co.", "2026-12-28T10:00:00.123+00:00", "json")).toBe(
      "backup-klinik-a-b-co-2026-12-28T10-00-00-123-00-00.json",
    );
  });

  it("falls back when the company name has no usable letters", () => {
    expect(backupFileName("诊所", "2026", "csv")).toBe("backup-company-2026.csv");
  });
});
