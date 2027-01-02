import { describe, it, expect } from "vitest";
import { payslipEmployeePosition, withFinalizedDetails, FORMER_EMPLOYEE_LABEL } from "@/domain/payslipEmployee";
import { demoEmployees, generateDemoPayroll } from "@/domain/seedData";
import type { Payslip } from "@/domain/types";

const [payslip] = generateDemoPayroll().payslips;

describe("payslipEmployeePosition", () => {
  it("shows the employee's position while they are employed", () => {
    expect(payslipEmployeePosition(payslip)).toBe(demoEmployees[0].position);
  });

  it("labels a removed employee as a former employee and keeps their name", () => {
    const removed: Payslip = { ...payslip, employee: { ...demoEmployees[0], deleted: true, status: "TERMINATED" } };

    expect(payslipEmployeePosition(removed)).toBe(FORMER_EMPLOYEE_LABEL);
    expect(removed.employee?.name).toBe(demoEmployees[0].name);
  });

  it("is blank when the payslip has no employee record", () => {
    expect(payslipEmployeePosition({ ...payslip, employee: undefined })).toBe("");
  });
});

describe("withFinalizedDetails", () => {
  it("prefers the finalized details and keeps everything else current", () => {
    const current = { ...demoEmployees[0], position: "Matron", email: "new@example.com" };

    expect(withFinalizedDetails(current, { position: "Nurse" })).toEqual({ ...current, position: "Nurse" });
  });

  it("uses the current record when nothing was finalized", () => {
    expect(withFinalizedDetails(demoEmployees[0], undefined)).toEqual(demoEmployees[0]);
    expect(withFinalizedDetails(undefined, { position: "Nurse" })).toBeUndefined();
  });
});
