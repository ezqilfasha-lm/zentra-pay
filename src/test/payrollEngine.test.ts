import { describe, it, expect } from "vitest";
import { calculatePayroll } from "@/domain/payrollEngine";
import { SKBBK_PERIOD } from "@/test-utils";
import { defaultStatutoryConfig, perkesoTable, demoEmployees } from "@/domain/seedData";

describe("payrollEngine", () => {
  it("calculates payroll for Dr. Siti (RM 8500 basic + RM 1500 allowances)", () => {
    const emp = demoEmployees[0]; // Dr. Siti, basic 8500, allowances 1500
    const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable);

    expect(result.grossPay).toBe(10000);
    // EPF employee: 10000 wages (8500 + 1500) * 0.11 = 1100
    expect(result.deductions.epfEmployee).toBe(1100);
    // EPF employer: wages > 5000 so 12% of 10000 = 1200
    expect(result.employerContributions.epfEmployer).toBe(1200);
    expect(result.deductions.eisEmployee).toBe(11.9);
    expect(result.employerContributions.eisEmployer).toBe(11.9);
    // Net should be gross - total deductions
    expect(result.netPay).toBeCloseTo(result.grossPay - result.totalDeductions, 2);
    expect(result.netPay).toBeGreaterThan(0);
  });

  it("calculates payroll for Lim Wei Ling (RM 2200 basic + RM 300 allowances)", () => {
    const emp = demoEmployees[3]; // Lim Wei Ling, basic 2200, allowances 300
    const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable);

    expect(result.grossPay).toBe(2500);
    // EPF employee: 2500 wages (2200 + 300) * 0.11 = 275
    expect(result.deductions.epfEmployee).toBe(275);
    // EPF employer: wages <= 5000 so 13% of 2500 = 325
    expect(result.employerContributions.epfEmployer).toBe(325);
    expect(result.deductions.eisEmployee).toBe(4.9);
    expect(result.netPay).toBeCloseTo(result.grossPay - result.totalDeductions, 2);
  });

  it("handles overtime and bonus", () => {
    const emp = demoEmployees[1];
    const result = calculatePayroll(
      { period: SKBBK_PERIOD, employee: emp, overtime: 500, bonus: 1000 },
      defaultStatutoryConfig,
      perkesoTable
    );

    expect(result.earnings.overtime).toBe(500);
    expect(result.earnings.bonus).toBe(1000);
    expect(result.grossPay).toBe(emp.basicSalary + emp.allowances + 500 + 1000);
  });

  it("calculates all 5 employees without errors", () => {
    for (const emp of demoEmployees) {
      const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable);
      expect(result.grossPay).toBeGreaterThan(0);
      expect(result.netPay).toBeGreaterThan(0);
      expect(result.totalDeductions).toBeGreaterThan(0);
    }
  });

  it("includes custom earnings and deductions in payroll", () => {
    const emp = {
      ...demoEmployees[0],
      customPayItems: [
        { id: "ci-1", name: "Housing Allowance", type: "earning" as const, frequency: "fixed" as const, amount: 500, affectsStatutory: false, active: true },
        { id: "ci-2", name: "Loan Repayment", type: "deduction" as const, frequency: "fixed" as const, amount: 200, affectsStatutory: false, active: true },
        { id: "ci-3", name: "Inactive Item", type: "earning" as const, frequency: "fixed" as const, amount: 999, affectsStatutory: false, active: false },
      ],
    };
    const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable);

    // Gross should include Housing Allowance (500) but not inactive item
    expect(result.grossPay).toBe(10000 + 500);
    // Custom earnings should appear
    expect(result.earnings.customEarnings).toHaveLength(1);
    expect(result.earnings.customEarnings![0].name).toBe("Housing Allowance");
    // Custom deductions should appear
    expect(result.deductions.customDeductions).toHaveLength(1);
    expect(result.deductions.customDeductions![0].amount).toBe(200);
    // Total deductions should include loan repayment
    expect(result.totalDeductions).toBeGreaterThan(0);
    // Net = gross - total deductions (including custom deduction)
    expect(result.netPay).toBeCloseTo(result.grossPay - result.totalDeductions, 2);
  });

  it("handles percentage-based custom items", () => {
    const emp = {
      ...demoEmployees[0], // basic 8500
      customPayItems: [
        { id: "ci-1", name: "Performance Bonus", type: "earning" as const, frequency: "percentage" as const, amount: 10, affectsStatutory: true, active: true },
      ],
    };
    const result = calculatePayroll({ period: SKBBK_PERIOD, employee: emp }, defaultStatutoryConfig, perkesoTable);
    // 10% of 8500 basic = 850
    expect(result.earnings.customEarnings![0].amount).toBe(850);
    expect(result.grossPay).toBe(10000 + 850);
  });
});
