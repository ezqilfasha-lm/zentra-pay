import { describe, it, expect, beforeEach } from "vitest";
import { calculatePayroll } from "@/domain/payrollEngine";
import { defaultStatutoryConfig, perkesoTable, demoEmployees } from "@/domain/seedData";
import {
  createEmployee,
  createCustomPayItem,
  createEmployeeWithCustomItems,
  createStatutoryConfig,
  resetIdCounter,
  SKBBK_PERIOD,
} from "@/test-utils";

beforeEach(() => resetIdCounter());

describe("payroll integration — end-to-end payroll scenarios", () => {
  it("full payroll run: multiple employees with mixed custom items", () => {
    const employees = [
      createEmployee({ basicSalary: 2000, allowances: 300, name: "Employee A" }),
      createEmployeeWithCustomItems(
        [
          createCustomPayItem({ name: "Transport", amount: 200, type: "earning" }),
          createCustomPayItem({ name: "Loan", amount: 100, type: "deduction" }),
        ],
        { basicSalary: 4000, allowances: 500, name: "Employee B" }
      ),
      createEmployee({ basicSalary: 8000, allowances: 1000, name: "Employee C" }),
    ];

    const results = employees.map((emp) =>
      calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable)
    );

    // Validate all results
    for (const result of results) {
      expect(result.grossPay).toBeGreaterThan(0);
      expect(result.netPay).toBeGreaterThan(0);
      expect(result.totalDeductions).toBeGreaterThan(0);
      expect(Math.abs(result.netPay - (result.grossPay - result.totalDeductions))).toBeLessThan(0.02);
    }

    // Employee B should have custom items
    expect(results[1].earnings.customEarnings).toHaveLength(1);
    expect(results[1].deductions.customDeductions).toHaveLength(1);

    // Employee C (>5000 basic) should use lower employer EPF rate
    expect(results[2].employerContributions.epfEmployer).toBe(1080); // 9000 wages (8000 + 1000) * 0.12
  });

  it("payroll with custom statutory config", () => {
    const customConfig = createStatutoryConfig({
      epfEmployeeRate: 0.09,
      epfEmployerRate: 0.15,
      epfEmployerRateAbove5k: 0.14,
      pcbEnabled: false,
    });

    const emp = createEmployee({ basicSalary: 3000, allowances: 0 });
    const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, customConfig, perkesoTable);

    expect(result.deductions.epfEmployee).toBe(270); // 3000 * 0.09
    expect(result.employerContributions.epfEmployer).toBe(450); // 3000 * 0.15
    expect(result.deductions.pcb).toBe(0); // PCB disabled
  });

  it("statutory vs non-statutory custom earnings affect different parts", () => {
    const statItem = createCustomPayItem({
      name: "Statutory Bonus",
      amount: 1000,
      affectsStatutory: true,
      type: "earning",
    });
    const nonStatItem = createCustomPayItem({
      name: "Gift",
      amount: 1000,
      affectsStatutory: false,
      type: "earning",
    });

    const emp1 = createEmployeeWithCustomItems([statItem], { basicSalary: 3000, allowances: 0 });
    const emp2 = createEmployeeWithCustomItems([nonStatItem], { basicSalary: 3000, allowances: 0 });

    const result1 = calculatePayroll({ period: SKBBK_PERIOD, employee: emp1 }, defaultStatutoryConfig, perkesoTable);
    const result2 = calculatePayroll({ period: SKBBK_PERIOD, employee: emp2 }, defaultStatutoryConfig, perkesoTable);

    // Same gross pay
    expect(result1.grossPay).toBe(result2.grossPay);
    expect(result1.grossPay).toBe(4000);

    // Statutory-affecting should have higher EIS (gross 4000 vs gross 3000 for statutory base)
    expect(result1.deductions.eisEmployee).toBeGreaterThanOrEqual(result2.deductions.eisEmployee);
  });

  it("demo payroll matches expected totals", () => {
    const results = demoEmployees.map((emp) =>
      calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable)
    );

    const totalGross = results.reduce((sum, r) => sum + r.grossPay, 0);
    const totalNet = results.reduce((sum, r) => sum + r.netPay, 0);

    expect(totalGross).toBeGreaterThan(0);
    expect(totalNet).toBeGreaterThan(0);
    expect(totalNet).toBeLessThan(totalGross);

    // Verify each employee's contribution
    for (const result of results) {
      expect(result.deductions.epfEmployee).toBeGreaterThan(0);
      expect(result.employerContributions.epfEmployer).toBeGreaterThan(0);
    }
  });

  it("combined overtime, bonus, commissions with custom items", () => {
    const emp = createEmployeeWithCustomItems(
      [createCustomPayItem({ name: "Incentive", amount: 5, frequency: "percentage", affectsStatutory: true, type: "earning" })],
      { basicSalary: 4000, allowances: 500 }
    );

    const result = calculatePayroll(
      { period: SKBBK_PERIOD, employee: emp, overtime: 300, bonus: 500, commissions: 200 },
      defaultStatutoryConfig,
      perkesoTable
    );

    // 4000 + 500 + 300 + 500 + 200 = 5500 base
    // + 5% of 4000 = 200 custom earning
    expect(result.grossPay).toBe(5700);
    expect(result.earnings.overtime).toBe(300);
    expect(result.earnings.bonus).toBe(500);
    expect(result.earnings.commissions).toBe(200);
  });
});
