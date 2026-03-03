import { create } from "zustand";
import type { Employee, PayrollRun, Payslip, StatutoryConfig } from "@/domain/types";
import { demoCompany, demoEmployees, defaultStatutoryConfig, generateDemoPayroll, socsoTable } from "@/domain/seedData";
import { calculatePayroll } from "@/domain/payrollEngine";

interface PayrollStore {
  companyName: string;
  employees: Employee[];
  payrollRuns: PayrollRun[];
  payslips: Payslip[];
  statutoryConfig: StatutoryConfig;
  
  addEmployee: (emp: Omit<Employee, "id" | "companyId" | "createdAt">) => void;
  updateEmployee: (id: string, emp: Partial<Employee>) => void;
  deleteEmployee: (id: string) => void;
  
  createPayrollRun: (month: number, year: number) => string;
  finalizePayrollRun: (id: string) => void;
  getPayslipsForRun: (runId: string) => Payslip[];
}

const { run: demoRun, payslips: demoPayslips } = generateDemoPayroll();

export const usePayrollStore = create<PayrollStore>((set, get) => ({
  companyName: demoCompany.name,
  employees: [...demoEmployees],
  payrollRuns: [demoRun],
  payslips: [...demoPayslips],
  statutoryConfig: defaultStatutoryConfig,

  addEmployee: (emp) => {
    const newEmp: Employee = {
      ...emp,
      id: `emp-${Date.now()}`,
      companyId: demoCompany.id,
      createdAt: new Date().toISOString(),
    };
    set((s) => ({ employees: [...s.employees, newEmp] }));
  },

  updateEmployee: (id, updates) => {
    set((s) => ({
      employees: s.employees.map((e) => (e.id === id ? { ...e, ...updates } : e)),
    }));
  },

  deleteEmployee: (id) => {
    set((s) => ({ employees: s.employees.filter((e) => e.id !== id) }));
  },

  createPayrollRun: (month, year) => {
    const id = `pr-${Date.now()}`;
    const { employees, statutoryConfig } = get();
    const activeEmployees = employees.filter((e) => e.status === "ACTIVE");

    const newRun: PayrollRun = {
      id,
      companyId: demoCompany.id,
      month,
      year,
      status: "DRAFT",
      createdAt: new Date().toISOString(),
    };

    const newPayslips: Payslip[] = activeEmployees.map((emp, i) => {
      const result = calculatePayroll({ employee: emp }, statutoryConfig, socsoTable);
      return {
        id: `ps-${Date.now()}-${i}`,
        payrollRunId: id,
        employeeId: emp.id,
        employee: emp,
        ...result,
        createdAt: newRun.createdAt,
      };
    });

    set((s) => ({
      payrollRuns: [...s.payrollRuns, newRun],
      payslips: [...s.payslips, ...newPayslips],
    }));
    return id;
  },

  finalizePayrollRun: (id) => {
    set((s) => ({
      payrollRuns: s.payrollRuns.map((r) =>
        r.id === id ? { ...r, status: "FINALIZED" as const } : r
      ),
    }));
  },

  getPayslipsForRun: (runId) => {
    return get().payslips.filter((p) => p.payrollRunId === runId);
  },
}));
