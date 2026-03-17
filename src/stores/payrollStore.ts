import { create } from "zustand";
import type { Employee, PayrollRun, Payslip, StatutoryConfig, CustomPayItem } from "@/domain/types";
import { defaultStatutoryConfig, socsoTable } from "@/domain/seedData";
import { calculatePayroll } from "@/domain/payrollEngine";
// import { supabase } from "@/integrations/supabase/client";
import { getCurrentUser } from "@/firebase/auth";
import {
  getOne,
  getMany,
  getWhere,
  insertOne,
  updateOne,
  deleteOne,
  deleteWhere,
} from "@/firebase/firestore";

// DB row <-> domain mappers
function dbToEmployee(row: any): Employee {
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
    deleted: row.deleted || false,
    customPayItems: row.custom_pay_items as CustomPayItem[] | undefined,
    createdAt: row.created_at,
  };
}

function dbToPayrollRun(row: any): PayrollRun {
  return {
    id: row.id,
    companyId: row.company_id || row.user_id,
    month: row.month,
    year: row.year,
    status: row.status,
    createdAt: row.created_at,
  };
}

function dbToPayslip(row: any, employee?: Employee): Payslip {
  return {
    id: row.id,
    payrollRunId: row.payroll_run_id,
    employeeId: row.employee_id,
    employee,
    employeeNameSnapshot: row.employee_name_snapshot,
    employeeIcNumberSnapshot: row.employee_ic_number_snapshot,
    employeePositionSnapshot: row.employee_position_snapshot,
    employeeEpfNumberSnapshot: row.employee_epf_number_snapshot,
    employeeSocsoNumberSnapshot: row.employee_socso_number_snapshot,
    earnings: row.earnings,
    deductions: row.deductions,
    employerContributions: row.employer_contributions,
    grossPay: Number(row.gross_pay),
    totalDeductions: Number(row.total_deductions),
    netPay: Number(row.net_pay),
    createdAt: row.created_at,
  };
}

interface PayrollStore {
  companyName: string;
  companyRegistration: string;
  companyAddress: string;
  employees: Employee[];
  payrollRuns: PayrollRun[];
  payslips: Payslip[];
  statutoryConfig: StatutoryConfig;
  loading: boolean;
  initialized: boolean;

  updateCompany: (data: { name?: string; registrationNumber?: string; address?: string }) => Promise<void>;
  updateStatutoryConfig: (customRates: Partial<StatutoryConfig> | null) => Promise<void>;

  fetchAll: (companyId?: string | null) => Promise<void>;
  addEmployee: (emp: Omit<Employee, "id" | "companyId" | "createdAt">, companyId: string) => Promise<void>;
  updateEmployee: (id: string, emp: Partial<Employee>) => Promise<void>;
  deleteEmployee: (id: string) => Promise<void>;
  resetEmployees: (companyId: string) => Promise<void>;

  createPayrollRun: (month: number, year: number, companyId: string) => Promise<string | null>;
  finalizePayrollRun: (id: string) => Promise<void>;
  getPayslipsForRun: (runId: string) => Payslip[];
  generatePayslipForEmployee: (employeeId: string, month: number, year: number, companyId: string) => Promise<Payslip | null>;
}

export const usePayrollStore = create<PayrollStore>((set, get) => ({
  companyName: "My Company",
  companyRegistration: "",
  companyAddress: "",
  employees: [],
  payrollRuns: [],
  payslips: [],
  statutoryConfig: defaultStatutoryConfig,
  loading: false,
  initialized: false,

  updateCompany: async (data) => {
    const user = await getCurrentUser();
    if (!user) return;

    const updates: Record<string, unknown> = {};
    if (data.name !== undefined) updates.company_name = data.name;
    if (data.registrationNumber !== undefined) updates.company_registration = data.registrationNumber;
    if (data.address !== undefined) updates.company_address = data.address;

    const { error } = await updateOne("profiles", user.uid, updates);
    if (!error) {
      set((s) => ({
        companyName: data.name ?? s.companyName,
        companyRegistration: data.registrationNumber ?? s.companyRegistration,
        companyAddress: data.address ?? s.companyAddress,
      }));
    }
  },

  updateStatutoryConfig: async (customRates) => {
    const user = await getCurrentUser();
    if (!user) return;

    const { error } = await updateOne("profiles", user.uid, {
      custom_statutory_rates: customRates as any,
    });

    if (!error) {
      if (customRates) {
        set({ statutoryConfig: { ...defaultStatutoryConfig, ...customRates } });
      } else {
        set({ statutoryConfig: defaultStatutoryConfig });
      }
    }
  },

  fetchAll: async (companyId?: string | null) => {
    const user = await getCurrentUser();
    if (!user) return;

    set({ loading: true });

    const empPromise = companyId
      ? getWhere("employees", "company_id", "==", companyId, { field: "created_at", asc: true })
      : getMany("employees", { orderByField: "created_at", orderAsc: true });
    const runPromise = companyId
      ? getWhere("payroll_runs", "company_id", "==", companyId, { field: "created_at", asc: true })
      : getMany("payroll_runs", { orderByField: "created_at", orderAsc: true });
    const psPromise = companyId
      ? getWhere("payslips", "company_id", "==", companyId, { field: "created_at", asc: true })
      : getMany("payslips", { orderByField: "created_at", orderAsc: true });

    const [empRes, runRes, psRes, profileRes] = await Promise.all([
      empPromise,
      runPromise,
      psPromise,
      getOne("profiles", user.uid),
    ]);

    const employees = (empRes.data || []).map(dbToEmployee);
    const payrollRuns = (runRes.data || []).map(dbToPayrollRun);

    const empMap = new Map(employees.map((e) => [e.id, e]));
    const payslips = (psRes.data || []).map((row: any) =>
      dbToPayslip(row, empMap.get(row.employee_id))
    );

    const profile = profileRes.data as any;
    const customRates = profile?.custom_statutory_rates;
    const statutoryConfig = customRates
      ? { ...defaultStatutoryConfig, ...customRates }
      : defaultStatutoryConfig;

    set({
      employees, payrollRuns, payslips,
      companyName: profile?.company_name || "My Company",
      companyRegistration: profile?.company_registration || "",
      companyAddress: profile?.company_address || "",
      statutoryConfig,
      loading: false, initialized: true,
    });
  },

  addEmployee: async (emp, companyId) => {
    const user = await getCurrentUser();
    if (!user) return;

    const { data, error } = await insertOne("employees", {
      user_id: user.uid,
      company_id: companyId,
      name: emp.name,
      email: emp.email || null,
      ic_number: emp.icNumber,
      position: emp.position,
      tax_number: emp.taxNumber,
      epf_number: emp.epfNumber,
      socso_number: emp.socsoNumber,
      eis_number: emp.eisNumber,
      basic_salary: emp.basicSalary,
      allowances: emp.allowances,
      date_joined: emp.dateJoined || null,
      status: emp.status,
      deleted: false,
      custom_pay_items: (emp.customPayItems || []) as any,
    });

    if (!error && data) {
      const newEmp = dbToEmployee(data);
      set((s) => ({ employees: [...s.employees, newEmp] }));
    }
  },

  updateEmployee: async (id, updates) => {
    const dbUpdates: any = {};
    if (updates.name !== undefined) dbUpdates.name = updates.name;
    if (updates.email !== undefined) dbUpdates.email = updates.email || null;
    if (updates.icNumber !== undefined) dbUpdates.ic_number = updates.icNumber;
    if (updates.position !== undefined) dbUpdates.position = updates.position;
    if (updates.taxNumber !== undefined) dbUpdates.tax_number = updates.taxNumber;
    if (updates.epfNumber !== undefined) dbUpdates.epf_number = updates.epfNumber;
    if (updates.socsoNumber !== undefined) dbUpdates.socso_number = updates.socsoNumber;
    if (updates.eisNumber !== undefined) dbUpdates.eis_number = updates.eisNumber;
    if (updates.basicSalary !== undefined) dbUpdates.basic_salary = updates.basicSalary;
    if (updates.allowances !== undefined) dbUpdates.allowances = updates.allowances;
    if (updates.dateJoined !== undefined) dbUpdates.date_joined = updates.dateJoined || null;
    if (updates.status !== undefined) dbUpdates.status = updates.status;
    if (updates.deleted !== undefined) dbUpdates.deleted = updates.deleted;
    if (updates.customPayItems !== undefined) dbUpdates.custom_pay_items = updates.customPayItems;

    const { error } = await updateOne("employees", id, dbUpdates);

    if (!error) {
      const { data } = await getOne("employees", id);
      if (data) {
        const updated = dbToEmployee(data);
        set((s) => ({
          employees: s.employees.map((e) => (e.id === id ? updated : e)),
        }));
      }
    }
  },

  deleteEmployee: async (id) => {
    // Soft delete: mark employee as deleted and terminated instead of removing the record.
    const { error } = await updateOne("employees", id, { deleted: true, status: "TERMINATED" as any });
    if (!error) {
      set((s) => ({
        employees: s.employees.map((e) =>
          e.id === id ? { ...e, deleted: true, status: "TERMINATED" } : e
        ),
      }));
    }
  },

  resetEmployees: async (companyId) => {
    const user = await getCurrentUser();
    if (!user) return;

    await deleteWhere("payslips", "company_id", companyId);
    await deleteWhere("payroll_runs", "company_id", companyId);
    await deleteWhere("employees", "company_id", companyId);

    set({ employees: [], payslips: [], payrollRuns: [] });
  },

  createPayrollRun: async (month, year, companyId) => {
    const user = await getCurrentUser();
    if (!user) return null;

    const { employees, statutoryConfig } = get();
    // Only include active, non-deleted employees in new payroll runs.
    const activeEmployees = employees.filter((e) => e.status === "ACTIVE" && !e.deleted);

    // Check if attendance-based overtime is enabled
    const overtimeEnabled = (statutoryConfig as any).attendanceOvertimeEnabled || false;
    const overtimeThreshold = (statutoryConfig as any).overtimeHoursThreshold || 8;
    const overtimeMultiplier = (statutoryConfig as any).overtimeRateMultiplier || 1.5;

    // Fetch attendance logs for this period if overtime is enabled
    let employeeOvertimeHours: Map<string, number> = new Map();
    
    if (overtimeEnabled) {
      const startDate = new Date(year, month - 1, 1);
      const endDate = new Date(year, month, 0, 23, 59, 59);
      
      const { data: attendanceLogs } = await getWhere<any>(
        "attendance_logs",
        "company_id",
        "==",
        companyId
      );

      // Calculate overtime hours per employee
      if (attendanceLogs) {
        attendanceLogs
          .filter((log) => log.clock_in >= startDate.toISOString() && log.clock_in <= endDate.toISOString())
          .forEach((log) => {
            const hours = Number(log.total_hours) || 0;
            const overtime = Math.max(0, hours - overtimeThreshold);
            const current = employeeOvertimeHours.get(log.employee_id) || 0;
            employeeOvertimeHours.set(log.employee_id, current + overtime);
          });
      }
    }

    const { data: runData, error: runError } = await insertOne("payroll_runs", {
      user_id: user.uid,
      company_id: companyId,
      month,
      year,
      status: "DRAFT",
    } as any);

    if (runError || !runData) return null;
    const newRun = dbToPayrollRun(runData);

    const payslipInserts = activeEmployees.map((emp) => {
      // Calculate overtime pay if enabled
      let overtimePay = 0;
      if (overtimeEnabled) {
        const overtimeHours = employeeOvertimeHours.get(emp.id) || 0;
        if (overtimeHours > 0) {
          // Hourly rate = basic salary / (standard hours per month, ~176 hours for 8h × 22 days)
          const monthlyHours = overtimeThreshold * 22;
          const hourlyRate = emp.basicSalary / monthlyHours;
          overtimePay = Math.round(overtimeHours * hourlyRate * overtimeMultiplier * 100) / 100;
        }
      }

      const result = calculatePayroll(
        { employee: emp, overtime: overtimePay },
        statutoryConfig,
        socsoTable
      );
      return {
        user_id: user.uid,
        company_id: companyId,
        payroll_run_id: newRun.id,
        employee_id: emp.id,
        employee_name_snapshot: emp.name,
        employee_ic_number_snapshot: emp.icNumber,
        employee_position_snapshot: emp.position,
        employee_epf_number_snapshot: emp.epfNumber,
        employee_socso_number_snapshot: emp.socsoNumber,
        earnings: result.earnings as any,
        deductions: result.deductions as any,
        employer_contributions: result.employerContributions as any,
        gross_pay: result.grossPay,
        total_deductions: result.totalDeductions,
        net_pay: result.netPay,
      };
    });

    const newPayslips: Payslip[] = [];
    for (const payload of payslipInserts) {
      const { data: psRow } = await insertOne("payslips", payload);
      if (psRow) {
        const emp = activeEmployees.find((e) => e.id === payload.employee_id);
        newPayslips.push(dbToPayslip(psRow, emp));
      }
    }

    set((s) => ({
      payrollRuns: [...s.payrollRuns, newRun],
      payslips: [...s.payslips, ...newPayslips],
    }));

    return newRun.id;
  },

  finalizePayrollRun: async (id) => {
    const { error } = await updateOne("payroll_runs", id, { status: "FINALIZED" });

    if (!error) {
      set((s) => ({
        payrollRuns: s.payrollRuns.map((r) =>
          r.id === id ? { ...r, status: "FINALIZED" as const } : r
        ),
      }));
    }
  },

  getPayslipsForRun: (runId) => {
    return get().payslips.filter((p) => p.payrollRunId === runId);
  },

  generatePayslipForEmployee: async (employeeId, month, year, companyId) => {
    const user = await getCurrentUser();
    if (!user) return null;

    const { employees, statutoryConfig, payrollRuns, payslips } = get();
    const emp = employees.find((e) => e.id === employeeId && !e.deleted);
    if (!emp) return null;

    let run = payrollRuns.find((r) => r.month === month && r.year === year && r.companyId === companyId);
    if (!run) {
      const { data: runData, error } = await insertOne("payroll_runs", {
        user_id: user.uid,
        company_id: companyId,
        month,
        year,
        status: "DRAFT",
      });
      if (error || !runData) return null;
      run = dbToPayrollRun(runData);
      set((s) => ({ payrollRuns: [...s.payrollRuns, run!] }));
    }

    const existing = payslips.find((p) => p.payrollRunId === run!.id && p.employeeId === employeeId);
    if (existing) return existing;

    const result = calculatePayroll({ employee: emp }, statutoryConfig, socsoTable);
    const { data: psData, error: psError } = await insertOne("payslips", {
      user_id: user.uid,
      company_id: companyId,
      payroll_run_id: run.id,
      employee_id: emp.id,
      employee_name_snapshot: emp.name,
      employee_ic_number_snapshot: emp.icNumber,
      employee_position_snapshot: emp.position,
      employee_epf_number_snapshot: emp.epfNumber,
      employee_socso_number_snapshot: emp.socsoNumber,
      earnings: result.earnings as any,
      deductions: result.deductions as any,
      employer_contributions: result.employerContributions as any,
      gross_pay: result.grossPay,
      total_deductions: result.totalDeductions,
      net_pay: result.netPay,
    });

    if (psError || !psData) return null;
    const newPayslip = dbToPayslip(psData, emp);
    set((s) => ({ payslips: [...s.payslips, newPayslip] }));
    return newPayslip;
  },
}));
