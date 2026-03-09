import { describe, it, expect, beforeEach } from "vitest";
import {
  createDbEmployeeRow,
  createDbPayrollRunRow,
  createDbPayslipRow,
  resetIdCounter,
} from "@/test-utils";

// Extract the mapper logic from payrollStore (testing the transformation pattern)
function dbToEmployee(row: any) {
  return {
    id: row.id,
    companyId: row.company_id || row.user_id,
    name: row.name,
    email: row.email || undefined,
    icNumber: row.ic_number,
    position: row.position,
    taxNumber: row.tax_number,
    epfNumber: row.epf_number,
    socsoNumber: row.socso_number,
    eisNumber: row.eis_number,
    basicSalary: Number(row.basic_salary),
    allowances: Number(row.allowances),
    dateJoined: row.date_joined || "",
    status: row.status,
    customPayItems: row.custom_pay_items,
    createdAt: row.created_at,
  };
}

function dbToPayrollRun(row: any) {
  return {
    id: row.id,
    companyId: row.company_id || row.user_id,
    month: row.month,
    year: row.year,
    status: row.status,
    createdAt: row.created_at,
  };
}

function dbToPayslip(row: any, employee?: any) {
  return {
    id: row.id,
    payrollRunId: row.payroll_run_id,
    employeeId: row.employee_id,
    employee,
    earnings: row.earnings,
    deductions: row.deductions,
    employerContributions: row.employer_contributions,
    grossPay: Number(row.gross_pay),
    totalDeductions: Number(row.total_deductions),
    netPay: Number(row.net_pay),
    createdAt: row.created_at,
  };
}

beforeEach(() => resetIdCounter());

describe("payrollStore — DB row mappers", () => {
  describe("dbToEmployee", () => {
    it("maps snake_case DB row to camelCase domain object", () => {
      const row = createDbEmployeeRow({
        name: "Ali",
        basic_salary: 4000,
        allowances: 600,
      });
      const emp = dbToEmployee(row);

      expect(emp.name).toBe("Ali");
      expect(emp.basicSalary).toBe(4000);
      expect(emp.allowances).toBe(600);
      expect(emp.icNumber).toBeDefined();
      expect(emp.companyId).toBe("comp-test");
    });

    it("handles null email by converting to undefined", () => {
      const row = createDbEmployeeRow({ email: null });
      const emp = dbToEmployee(row);
      expect(emp.email).toBeUndefined();
    });

    it("handles string email", () => {
      const row = createDbEmployeeRow({ email: "test@example.com" });
      const emp = dbToEmployee(row);
      expect(emp.email).toBe("test@example.com");
    });

    it("falls back to user_id when company_id is null", () => {
      const row = createDbEmployeeRow({ company_id: null, user_id: "fallback-user" });
      const emp = dbToEmployee(row);
      expect(emp.companyId).toBe("fallback-user");
    });

    it("handles null date_joined with empty string", () => {
      const row = createDbEmployeeRow({ date_joined: null });
      const emp = dbToEmployee(row);
      expect(emp.dateJoined).toBe("");
    });

    it("converts string salary to number", () => {
      const row = createDbEmployeeRow({ basic_salary: "3500.50" });
      const emp = dbToEmployee(row);
      expect(emp.basicSalary).toBe(3500.5);
      expect(typeof emp.basicSalary).toBe("number");
    });
  });

  describe("dbToPayrollRun", () => {
    it("maps DB row to domain object", () => {
      const row = createDbPayrollRunRow({ month: 6, year: 2025 });
      const run = dbToPayrollRun(row);

      expect(run.month).toBe(6);
      expect(run.year).toBe(2025);
      expect(run.status).toBe("DRAFT");
      expect(run.companyId).toBe("comp-test");
    });

    it("falls back to user_id when company_id is null", () => {
      const row = createDbPayrollRunRow({ company_id: null, user_id: "uid" });
      const run = dbToPayrollRun(row);
      expect(run.companyId).toBe("uid");
    });
  });

  describe("dbToPayslip", () => {
    it("maps DB row to domain object", () => {
      const row = createDbPayslipRow();
      const ps = dbToPayslip(row);

      expect(ps.payrollRunId).toBe("pr-001");
      expect(ps.employeeId).toBe("emp-001");
      expect(ps.grossPay).toBe(3500);
      expect(typeof ps.netPay).toBe("number");
    });

    it("attaches employee reference when provided", () => {
      const row = createDbPayslipRow();
      const emp = dbToEmployee(createDbEmployeeRow({ name: "Attached Employee" }));
      const ps = dbToPayslip(row, emp);

      expect(ps.employee).toBeDefined();
      expect(ps.employee.name).toBe("Attached Employee");
    });

    it("has undefined employee when not provided", () => {
      const row = createDbPayslipRow();
      const ps = dbToPayslip(row);
      expect(ps.employee).toBeUndefined();
    });

    it("preserves earnings/deductions JSON structures", () => {
      const row = createDbPayslipRow({
        earnings: { basicSalary: 5000, allowances: 0, overtime: 100, bonus: 0, commissions: 0 },
      });
      const ps = dbToPayslip(row);
      expect(ps.earnings.basicSalary).toBe(5000);
      expect(ps.earnings.overtime).toBe(100);
    });
  });
});
