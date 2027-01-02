import { describe, it, expect, beforeEach } from "vitest";
import { calculatePayroll } from "@/domain/payrollEngine";
import { defaultStatutoryConfig, perkesoTable, demoEmployees } from "@/domain/seedData";
import {
  createEmployee,
  createMinWageEmployee,
  createHighSalaryEmployee,
  createCustomPayItem,
  createEmployeeWithCustomItems,
  createStatutoryConfig,
  resetIdCounter,
  SKBBK_PERIOD,
} from "@/test-utils";
import { salaryTestCases, expectClose } from "@/test-utils/testHelpers";

beforeEach(() => resetIdCounter());

describe("payrollEngine — calculatePayroll", () => {
  // ─── Basic Earnings ────────────────────────────────────────────────
  describe("earnings calculation", () => {
    it("calculates basic gross pay from salary + allowances", () => {
      const emp = createEmployee({ basicSalary: 3000, allowances: 500 });
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable);
      expect(result.grossPay).toBe(3500);
      expect(result.earnings.basicSalary).toBe(3000);
      expect(result.earnings.allowances).toBe(500);
    });

    it("includes overtime in gross pay", () => {
      const emp = createEmployee({ basicSalary: 3000, allowances: 0 });
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp, overtime: 400 }, defaultStatutoryConfig, perkesoTable);
      expect(result.grossPay).toBe(3400);
      expect(result.earnings.overtime).toBe(400);
    });

    it("includes bonus in gross pay", () => {
      const emp = createEmployee({ basicSalary: 2000, allowances: 0 });
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp, bonus: 1000 }, defaultStatutoryConfig, perkesoTable);
      expect(result.grossPay).toBe(3000);
      expect(result.earnings.bonus).toBe(1000);
    });

    it("includes commissions in gross pay", () => {
      const emp = createEmployee({ basicSalary: 2000, allowances: 0 });
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp, commissions: 500 }, defaultStatutoryConfig, perkesoTable);
      expect(result.grossPay).toBe(2500);
      expect(result.earnings.commissions).toBe(500);
    });

    it("handles zero allowances", () => {
      const emp = createEmployee({ basicSalary: 2000, allowances: 0 });
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable);
      expect(result.grossPay).toBe(2000);
    });

    it("handles all extras combined", () => {
      const emp = createEmployee({ basicSalary: 3000, allowances: 500 });
      const result = calculatePayroll(
        { period: SKBBK_PERIOD, employee: emp, overtime: 200, bonus: 1000, commissions: 300 },
        defaultStatutoryConfig,
        perkesoTable
      );
      expect(result.grossPay).toBe(5000);
    });
  });

  // ─── EPF Calculation ───────────────────────────────────────────────
  describe("EPF calculation", () => {
    it("leaves overtime out of EPF but keeps it in SOCSO and EIS", () => {
      const employee = createEmployee({ basicSalary: 3000, allowances: 0 });
      const run = (overtime: number) =>
        calculatePayroll({ period: SKBBK_PERIOD, employee, overtime }, defaultStatutoryConfig, perkesoTable);

      expect(run(400).deductions.epfEmployee).toBe(330);
      expect(run(400).employerContributions.epfEmployer).toBe(390);
      expect(run(400).deductions.socsoEmployee).toBeGreaterThan(run(0).deductions.socsoEmployee);
      expect(run(400).deductions.eisEmployee).toBeGreaterThan(run(0).deductions.eisEmployee);
    });

    it("does not let overtime move the employer to the rate for wages above RM5,000", () => {
      const employee = createEmployee({ basicSalary: 4900, allowances: 0 });
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee, overtime: 400 }, defaultStatutoryConfig, perkesoTable);
      expect(result.employerContributions.epfEmployer).toBe(637);
    });

    it("calculates EPF employee contribution at 11%", () => {
      const emp = createEmployee({ basicSalary: 3000, allowances: 500 });
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable);
      // EPF is on EPF wages (basic + allowances): 3500 * 0.11 = 385
      expect(result.deductions.epfEmployee).toBe(385);
    });

    it("uses 13% employer rate for salary <= 5000", () => {
      const emp = createEmployee({ basicSalary: 4000, allowances: 0 });
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable);
      expect(result.employerContributions.epfEmployer).toBe(520); // 4000 * 0.13
    });

    it("uses 12% employer rate for salary > 5000", () => {
      const emp = createEmployee({ basicSalary: 6000, allowances: 0 });
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable);
      expect(result.employerContributions.epfEmployer).toBe(720); // 6000 * 0.12
    });

    it("boundary: exactly 5000 uses 13% rate", () => {
      const emp = createEmployee({ basicSalary: 5000, allowances: 0 });
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable);
      expect(result.employerContributions.epfEmployer).toBe(650); // 5000 * 0.13
    });

    it("boundary: 5001 uses 12% rate on the RM5,000.01-5,100 band", () => {
      const emp = createEmployee({ basicSalary: 5001, allowances: 0 });
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable);
      expect(result.employerContributions.epfEmployer).toBe(612); // 5100 * 0.12
    });

    it.each([
      [4890, 441, 735],
      [6350, 576, 896],
      [20050, 1805, 2807],
    ])("applies custom rates to the same wage bands: RM%s → employee %s, employer %s", (wage, employee, employer) => {
      const customConfig = createStatutoryConfig({ epfEmployeeRate: 0.09, epfEmployerRate: 0.15, epfEmployerRateAbove5k: 0.14 });
      const emp = createEmployee({ basicSalary: wage, allowances: 0 });
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, customConfig, perkesoTable);
      expect(result.deductions.epfEmployee).toBe(employee);
      expect(result.employerContributions.epfEmployer).toBe(employer);
    });

    it("leaves overtime out of EPF but keeps it in SOCSO", () => {
      const emp = createEmployee({ basicSalary: 3000, allowances: 0 });
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp, overtime: 500 }, defaultStatutoryConfig, perkesoTable);
      expect(result.grossPay).toBe(3500);
      expect(result.deductions.epfEmployee).toBe(330);
      expect(result.employerContributions.epfEmployer).toBe(390);
      expect(result.deductions.socsoEmployee).toBe(17.25);
    });

    it("keeps the 13% employer rate when only overtime takes pay above RM5,000", () => {
      const emp = createEmployee({ basicSalary: 4900, allowances: 0 });
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp, overtime: 500 }, defaultStatutoryConfig, perkesoTable);
      expect(result.employerContributions.epfEmployer).toBe(637);
    });
  });

  // ─── EIS Calculation ───────────────────────────────────────────────
  describe("EIS calculation", () => {
    it("uses the PERKESO band amount for the statutory gross", () => {
      const emp = createEmployee({ basicSalary: 3000, allowances: 500 });
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable);
      expect(result.deductions.eisEmployee).toBe(6.9);
      expect(result.employerContributions.eisEmployer).toBe(6.9);
    });

    it("caps EIS at the RM6,000 band", () => {
      const emp = createHighSalaryEmployee({ basicSalary: 10000, allowances: 0 });
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable);
      expect(result.deductions.eisEmployee).toBe(11.9);
      expect(result.employerContributions.eisEmployer).toBe(11.9);
    });
  });

  // ─── PCB / Tax Calculation ─────────────────────────────────────────
  describe("PCB / Tax calculation", () => {
    it("calculates PCB when enabled", () => {
      const emp = createEmployee({ basicSalary: 5000, allowances: 0 });
      const config = createStatutoryConfig({ pcbEnabled: true });
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, config, perkesoTable);
      expect(result.deductions.pcb).toBeGreaterThan(0);
    });

    it("skips PCB when disabled", () => {
      const emp = createEmployee({ basicSalary: 5000, allowances: 0 });
      const config = createStatutoryConfig({ pcbEnabled: false });
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, config, perkesoTable);
      expect(result.deductions.pcb).toBe(0);
    });

    it("returns 0 PCB for low income (annual <= 5000)", () => {
      const emp = createEmployee({ basicSalary: 400, allowances: 0 }); // 400 * 12 = 4800
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable);
      expect(result.deductions.pcb).toBe(0);
    });

    it("applies progressive tax on chargeable income after reliefs", () => {
      // Monthly 2000 => annual gross 24000. EPF employee = ceil(220) = 220 => annual 2640
      // (under the RM4,000 cap). Chargeable = 24000 - 9000 (personal) - 2640 = 12360.
      // Tax: first 5000 @0% = 0; next 7360 @1% = 73.60. Monthly = 73.60 / 12 ≈ 6.13.
      const emp = createEmployee({ basicSalary: 2000, allowances: 0 });
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable);
      expectClose(result.deductions.pcb, 73.6 / 12, 0.01);
    });
  });

  // ─── SOCSO Calculation ─────────────────────────────────────────────
  describe("SOCSO calculation", () => {
    it("finds correct SOCSO wage band", () => {
      const emp = createEmployee({ basicSalary: 2000, allowances: 0 });
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable);
      // Wage 2000, band 1900.01-2000 (PERKESO Cat 1): employee 9.75, employer 34.15
      expect(result.deductions.socsoEmployee).toBe(9.75);
      expect(result.employerContributions.socsoEmployer).toBe(34.15);
    });

    it("uses last band for wages above max in table", () => {
      const emp = createHighSalaryEmployee({ basicSalary: 50000, allowances: 0 });
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable);
      // Wages above the RM6,000 ceiling are capped at the top band (5900.01-6000)
      expect(result.deductions.socsoEmployee).toBe(29.75);
      expect(result.employerContributions.socsoEmployer).toBe(104.15);
    });
  });

  // ─── Custom Pay Items ──────────────────────────────────────────────
  describe("custom pay items", () => {
    it("adds fixed custom earnings to gross pay", () => {
      const emp = createEmployeeWithCustomItems([
        createCustomPayItem({ name: "Transport", amount: 200, type: "earning" }),
      ], { basicSalary: 3000, allowances: 0 });
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable);
      expect(result.grossPay).toBe(3200);
      expect(result.earnings.customEarnings).toHaveLength(1);
      expect(result.earnings.customEarnings![0].amount).toBe(200);
    });

    it("resolves percentage-based earnings from basic salary", () => {
      const emp = createEmployeeWithCustomItems([
        createCustomPayItem({ name: "Bonus", amount: 10, frequency: "percentage", type: "earning" }),
      ], { basicSalary: 5000, allowances: 0 });
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable);
      expect(result.earnings.customEarnings![0].amount).toBe(500); // 10% of 5000
    });

    it("includes custom deductions in total deductions", () => {
      const emp = createEmployeeWithCustomItems([
        createCustomPayItem({ name: "Loan", amount: 300, type: "deduction" }),
      ], { basicSalary: 3000, allowances: 0 });
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable);
      expect(result.deductions.customDeductions).toHaveLength(1);
      expect(result.netPay).toBe(result.grossPay - result.totalDeductions);
    });

    it("ignores inactive custom items", () => {
      const emp = createEmployeeWithCustomItems([
        createCustomPayItem({ name: "Active", amount: 100, active: true, type: "earning" }),
        createCustomPayItem({ name: "Inactive", amount: 999, active: false, type: "earning" }),
      ], { basicSalary: 3000, allowances: 0 });
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable);
      expect(result.grossPay).toBe(3100); // Only active item
      expect(result.earnings.customEarnings).toHaveLength(1);
    });

    it("statutory-affecting earnings influence statutory calculations", () => {
      const emp = createEmployeeWithCustomItems([
        createCustomPayItem({ name: "Stat Bonus", amount: 500, affectsStatutory: true, type: "earning" }),
      ], { basicSalary: 3000, allowances: 0 });
      const withStatutory = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable);

      const emp2 = createEmployeeWithCustomItems([
        createCustomPayItem({ name: "Non-Stat Bonus", amount: 500, affectsStatutory: false, type: "earning" }),
      ], { basicSalary: 3000, allowances: 0 });
      const withoutStatutory = calculatePayroll({ period: SKBBK_PERIOD, employee: emp2 }, defaultStatutoryConfig, perkesoTable);

      // Both should have same gross
      expect(withStatutory.grossPay).toBe(withoutStatutory.grossPay);
      // But EIS should differ (statutory gross includes 500 for first, not for second)
      expect(withStatutory.deductions.eisEmployee).toBeGreaterThanOrEqual(withoutStatutory.deductions.eisEmployee);
    });

    it("returns no customEarnings/customDeductions when none exist", () => {
      const emp = createEmployee();
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable);
      expect(result.earnings.customEarnings).toBeUndefined();
      expect(result.deductions.customDeductions).toBeUndefined();
    });
  });

  // ─── Net Pay ───────────────────────────────────────────────────────
  describe("net pay", () => {
    it("net pay = gross - total deductions", () => {
      const emp = createEmployee({ basicSalary: 4000, allowances: 600 });
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable);
      expectClose(result.netPay, result.grossPay - result.totalDeductions);
    });

    it("net pay is always positive for reasonable salaries", () => {
      for (const tc of salaryTestCases()) {
        const emp = createEmployee({ basicSalary: tc.salary, allowances: tc.allowances });
        const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable);
        expect(result.netPay).toBeGreaterThan(0);
      }
    });
  });

  // ─── Edge Cases ────────────────────────────────────────────────────
  describe("edge cases", () => {
    it("handles zero salary", () => {
      const emp = createEmployee({ basicSalary: 0, allowances: 0 });
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable);
      expect(result.grossPay).toBe(0);
      expect(result.netPay).toBe(0);
      expect(result.deductions).toMatchObject({ epfEmployee: 0, socsoEmployee: 0, eisEmployee: 0, skbbkEmployee: 0, pcb: 0 });
      expect(result.employerContributions).toEqual({ epfEmployer: 0, socsoEmployer: 0, eisEmployer: 0 });
    });

    it("handles employee with no custom items (undefined)", () => {
      const emp = createEmployee({ customPayItems: undefined });
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable);
      expect(result.grossPay).toBeGreaterThan(0);
    });

    it("handles employee with empty custom items array", () => {
      const emp = createEmployee({ customPayItems: [] });
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable);
      expect(result.grossPay).toBeGreaterThan(0);
    });

    it("handles very high salary", () => {
      const emp = createEmployee({ basicSalary: 100000, allowances: 0 });
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable);
      expect(result.grossPay).toBe(100000);
      expect(result.netPay).toBeGreaterThan(0);
      expect(result.deductions.eisEmployee).toBe(11.9);
    });
  });

  // ─── Demo Employees Regression ─────────────────────────────────────
  describe("demo employees regression", () => {
    it("calculates all demo employees without errors", () => {
      for (const emp of demoEmployees) {
        const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable);
        expect(result.grossPay).toBeGreaterThan(0);
        expect(result.netPay).toBeGreaterThan(0);
        expect(result.totalDeductions).toBeGreaterThan(0);
        expectClose(result.netPay, result.grossPay - result.totalDeductions);
      }
    });

    it("Dr. Siti: RM 8500 + RM 1500 = RM 10000 gross", () => {
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: demoEmployees[0] }, defaultStatutoryConfig, perkesoTable);
      expect(result.grossPay).toBe(10000);
      expect(result.deductions.epfEmployee).toBe(1100); // 10000 wages (8500 + 1500) * 0.11 — EPF on basic + allowances
    });
  });
});
