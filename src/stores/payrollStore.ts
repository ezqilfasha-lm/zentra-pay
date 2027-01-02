import { create } from "zustand";
import type { Employee, PayrollRun, Payslip, PayslipEmployeeDetails, StatutoryConfig, CustomPayItem } from "@/domain/types";
import { defaultStatutoryConfig, perkesoTable } from "@/domain/seedData";
import { defaultPayslipDesign, parsePayslipDesign, type PayslipDesign } from "@/domain/payslipDesign";
import { withFinalizedDetails } from "@/domain/payslipEmployee";
import { calculatePayroll } from "@/domain/payrollEngine";
import { computeOvertimePay, sumDailyOvertimeHours } from "@/domain/overtime";
import { supabase } from "@/integrations/supabase/client";

// Per-company settings persisted in companies.settings (jsonb).
interface OvertimeSettings {
  attendanceOvertimeEnabled: boolean;
  overtimeHoursThreshold: number;
  overtimeRateMultiplier: number;
}
interface CompanySettings {
  statutory?: Partial<StatutoryConfig> | null;
  overtime?: Partial<OvertimeSettings>;
  payslip?: PayslipDesign;
}

// Merge persisted per-company settings into the effective StatutoryConfig used by
// the payroll engine (statutory rates + overtime flags live on one object).
const STATUTORY_RATE_KEYS = ["epfEmployeeRate", "epfEmployerRate", "epfEmployerRateAbove5k"] as const;

function storedStatutoryOverrides(stored: Partial<StatutoryConfig> | null | undefined): Partial<StatutoryConfig> {
  const overrides: Partial<StatutoryConfig> = {};
  for (const key of STATUTORY_RATE_KEYS) {
    const rate = stored?.[key];
    if (typeof rate === "number" && Number.isFinite(rate) && rate >= 0 && rate <= 1) overrides[key] = rate;
  }
  if (typeof stored?.pcbEnabled === "boolean") overrides.pcbEnabled = stored.pcbEnabled;
  return overrides;
}

function mergeStatutoryConfig(settings: CompanySettings | null | undefined): StatutoryConfig {
  return { ...defaultStatutoryConfig, ...storedStatutoryOverrides(settings?.statutory), ...(settings?.overtime || {}) };
}

async function saveCompanySettings(companyId: string, patch: CompanySettings): Promise<CompanySettings | null> {
  const { data: companyRow, error: readError } = await supabase.from("companies").select("settings").eq("id", companyId).single();
  if (readError) return null;
  const newSettings: CompanySettings = { ...((companyRow?.settings as CompanySettings) || {}), ...patch };
  const { data: updatedRow, error } = await supabase
    .from("companies")
    .update({ settings: newSettings as any })
    .eq("id", companyId)
    .select("id")
    .maybeSingle();
  return error || !updatedRow ? null : newSettings;
}

async function fetchEmployeeOvertimeHours(
  companyId: string,
  month: number,
  year: number,
  threshold: number,
): Promise<Map<string, number>> {
  const startDate = new Date(year, month - 1, 1);
  const endDate = new Date(year, month, 0, 23, 59, 59);
  const { data } = await supabase
    .from("attendance_logs")
    .select("employee_id, clock_in, total_hours")
    .eq("company_id", companyId)
    .gte("clock_in", startDate.toISOString())
    .lte("clock_in", endDate.toISOString());

  const sessions = (data || []).map((log: { employee_id: string; clock_in: string; total_hours: number | null }) => ({
    employeeId: log.employee_id,
    clockIn: log.clock_in,
    hours: Number(log.total_hours) || 0,
  }));
  return sumDailyOvertimeHours(sessions, threshold);
}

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
    isForeignWorker: row.is_foreign_worker || false,
    isPermanentResident: row.is_permanent_resident || false,
    dateOfBirth: row.date_of_birth || "",
    skbbkOptedOut: row.skbbk_opted_out || false,
    customPayItems: row.custom_pay_items as CustomPayItem[] | undefined,
    employeeNo: row.employee_no || "",
    department: row.department || "",
    bankName: row.bank_name || "",
    bankAccount: row.bank_account || "",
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

function dbToEmployeeDetails(row: any): PayslipEmployeeDetails | undefined {
  if (!row) return undefined;
  return {
    name: row.name,
    icNumber: row.ic_number,
    position: row.position,
    employeeNo: row.employee_no,
    department: row.department,
    taxNumber: row.tax_number,
    epfNumber: row.epf_number,
    socsoNumber: row.socso_number,
    eisNumber: row.eis_number,
    bankName: row.bank_name,
    bankAccount: row.bank_account,
  };
}

function dbToPayslip(row: any, employee?: Employee): Payslip {
  const finalizedEmployeeDetails = dbToEmployeeDetails(row.employee_details);
  return {
    id: row.id,
    payrollRunId: row.payroll_run_id,
    employeeId: row.employee_id,
    employee: withFinalizedDetails(employee, finalizedEmployeeDetails),
    finalizedEmployeeDetails,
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
  payslipDesign: PayslipDesign;
  loading: boolean;
  initialized: boolean;

  updateStatutoryConfig: (customRates: Partial<StatutoryConfig> | null, companyId: string | null) => Promise<boolean>;
  updateOvertimeSettings: (overtime: OvertimeSettings, companyId: string | null) => Promise<boolean>;
  updatePayslipDesign: (design: PayslipDesign, companyId: string | null) => Promise<boolean>;

  fetchAll: (companyId?: string | null) => Promise<void>;
  addEmployee: (emp: Omit<Employee, "id" | "companyId" | "createdAt">, companyId: string) => Promise<boolean>;
  updateEmployee: (id: string, emp: Partial<Employee>) => Promise<boolean>;
  deleteEmployee: (id: string) => Promise<boolean>;
  resetEmployees: (companyId: string) => Promise<boolean>;

  createPayrollRun: (month: number, year: number, companyId: string) => Promise<string | null>;
  finalizePayrollRun: (id: string) => Promise<boolean>;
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
  payslipDesign: defaultPayslipDesign,
  loading: false,
  initialized: false,

  updateStatutoryConfig: async (customRates, companyId) => {
    if (!companyId) return false;
    const saved = await saveCompanySettings(companyId, { statutory: customRates });
    if (!saved) return false;
    set({ statutoryConfig: mergeStatutoryConfig(saved) });
    return true;
  },

  updateOvertimeSettings: async (overtime, companyId) => {
    if (!companyId) return false;
    const saved = await saveCompanySettings(companyId, { overtime });
    if (!saved) return false;
    set({ statutoryConfig: mergeStatutoryConfig(saved) });
    return true;
  },

  updatePayslipDesign: async (design, companyId) => {
    if (!companyId) return false;
    const saved = await saveCompanySettings(companyId, { payslip: design });
    if (!saved) return false;
    set({ payslipDesign: parsePayslipDesign(saved.payslip) });
    return true;
  },

  fetchAll: async (companyId?: string | null) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    set({ loading: true });

    // Build queries with optional company filter
    let empQuery = supabase.from("employees").select("*").order("created_at");
    let runQuery = supabase.from("payroll_runs").select("*").order("created_at");
    let psQuery = supabase.from("payslips").select("*").order("created_at");

    if (companyId) {
      empQuery = empQuery.eq("company_id", companyId);
      runQuery = runQuery.eq("company_id", companyId);
      psQuery = psQuery.eq("company_id", companyId);
    }

    // Company info + per-company settings come from the companies table (tenant
    // source of truth), not the per-user profile.
    const companyQuery = companyId
      ? supabase.from("companies").select("name, registration_number, address, settings").eq("id", companyId).single()
      : Promise.resolve({ data: null });

    const [empRes, runRes, psRes, companyRes] = await Promise.all([
      empQuery,
      runQuery,
      psQuery,
      companyQuery,
    ]);

    const allEmployees = (empRes.data || []).map(dbToEmployee);
    const employees = allEmployees.filter((e) => !e.deleted);
    const payrollRuns = (runRes.data || []).map(dbToPayrollRun);

    const empMap = new Map(allEmployees.map((e) => [e.id, e]));
    const payslips = (psRes.data || []).map((row: any) =>
      dbToPayslip(row, empMap.get(row.employee_id))
    );

    const company = (companyRes as any).data;
    const statutoryConfig = mergeStatutoryConfig(company?.settings as CompanySettings);

    set({
      employees, payrollRuns, payslips,
      companyName: company?.name || "My Company",
      companyRegistration: company?.registration_number || "",
      companyAddress: company?.address || "",
      statutoryConfig,
      payslipDesign: parsePayslipDesign((company?.settings as CompanySettings | undefined)?.payslip),
      loading: false, initialized: true,
    });
  },

  addEmployee: async (emp, companyId) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return false;

    const { data, error } = await supabase.from("employees").insert({
      user_id: user.id,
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
      is_foreign_worker: emp.isForeignWorker || false,
      is_permanent_resident: emp.isPermanentResident || false,
      date_of_birth: emp.dateOfBirth || null,
      skbbk_opted_out: emp.skbbkOptedOut || false,
      custom_pay_items: (emp.customPayItems || []) as any,
      employee_no: emp.employeeNo || "",
      department: emp.department || "",
      bank_name: emp.bankName || "",
      bank_account: emp.bankAccount || "",
    } as any).select().single();

    if (error || !data) return false;
    const newEmp = dbToEmployee(data);
    set((s) => ({ employees: [...s.employees, newEmp] }));
    return true;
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
    if (updates.isForeignWorker !== undefined) dbUpdates.is_foreign_worker = updates.isForeignWorker;
    if (updates.isPermanentResident !== undefined) dbUpdates.is_permanent_resident = updates.isPermanentResident;
    if (updates.dateOfBirth !== undefined) dbUpdates.date_of_birth = updates.dateOfBirth || null;
    if (updates.skbbkOptedOut !== undefined) dbUpdates.skbbk_opted_out = updates.skbbkOptedOut;
    if (updates.customPayItems !== undefined) dbUpdates.custom_pay_items = updates.customPayItems;
    if (updates.employeeNo !== undefined) dbUpdates.employee_no = updates.employeeNo;
    if (updates.department !== undefined) dbUpdates.department = updates.department;
    if (updates.bankName !== undefined) dbUpdates.bank_name = updates.bankName;
    if (updates.bankAccount !== undefined) dbUpdates.bank_account = updates.bankAccount;

    const { data, error } = await supabase.from("employees").update(dbUpdates).eq("id", id).select().single();

    if (error || !data) return false;
    const updated = dbToEmployee(data);
    set((s) => ({
      employees: s.employees.map((e) => (e.id === id ? updated : e)),
    }));
    return true;
  },

  deleteEmployee: async (id) => {
    const { data, error } = await supabase
      .from("employees")
      .update({ deleted: true, status: "TERMINATED" } as any)
      .eq("id", id)
      .select()
      .single();
    if (error || !data) return false;
    const formerEmployee = dbToEmployee(data);
    set((s) => ({
      employees: s.employees.filter((e) => e.id !== id),
      payslips: s.payslips.map((p) => (p.employeeId === id ? { ...p, employee: withFinalizedDetails(formerEmployee, p.finalizedEmployeeDetails) } : p)),
    }));
    return true;
  },

  resetEmployees: async (companyId) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return false;

    for (const table of ["payslips", "payroll_runs", "employees"] as const) {
      const { error } = await supabase.from(table).delete().eq("company_id", companyId);
      if (error) {
        await get().fetchAll(companyId);
        return false;
      }
    }

    set({ employees: [], payslips: [], payrollRuns: [] });
    return true;
  },

  createPayrollRun: async (month, year, companyId) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;

    const { employees, statutoryConfig } = get();
    const activeEmployees = employees.filter((e) => e.status === "ACTIVE");

    // Attendance-based overtime (per-company config)
    const overtimeEnabled = statutoryConfig.attendanceOvertimeEnabled || false;
    const overtimeThreshold = statutoryConfig.overtimeHoursThreshold || 8;
    const overtimeMultiplier = statutoryConfig.overtimeRateMultiplier || 1.5;

    const employeeOvertimeHours = overtimeEnabled
      ? await fetchEmployeeOvertimeHours(companyId, month, year, overtimeThreshold)
      : new Map<string, number>();

    const { data: runData, error: runError } = await supabase
      .from("payroll_runs")
      .insert({ user_id: user.id, company_id: companyId, month, year, status: "DRAFT" } as any)
      .select()
      .single();

    if (runError || !runData) return null;
    const newRun = dbToPayrollRun(runData);

    const payslipInserts = activeEmployees.map((emp) => {
      const overtimePay = overtimeEnabled
        ? computeOvertimePay(emp.basicSalary, employeeOvertimeHours.get(emp.id) || 0, overtimeThreshold, overtimeMultiplier)
        : 0;

      const result = calculatePayroll(
        { employee: emp, period: { month, year }, overtime: overtimePay },
        statutoryConfig,
        perkesoTable
      );
      return {
        user_id: user.id,
        company_id: companyId,
        payroll_run_id: newRun.id,
        employee_id: emp.id,
        earnings: result.earnings as any,
        deductions: result.deductions as any,
        employer_contributions: result.employerContributions as any,
        gross_pay: result.grossPay,
        total_deductions: result.totalDeductions,
        net_pay: result.netPay,
      };
    });

    const { data: psData, error: psError } = await supabase.from("payslips").insert(payslipInserts as any).select();
    if (psError) {
      const { error: rollbackError } = await supabase.from("payroll_runs").delete().eq("id", newRun.id);
      if (rollbackError) set((s) => ({ payrollRuns: [...s.payrollRuns, newRun] }));
      return null;
    }

    const empMap = new Map(activeEmployees.map((e) => [e.id, e]));
    const newPayslips = (psData || []).map((row: any) => dbToPayslip(row, empMap.get(row.employee_id)));

    set((s) => ({
      payrollRuns: [...s.payrollRuns, newRun],
      payslips: [...s.payslips, ...newPayslips],
    }));

    return newRun.id;
  },

  finalizePayrollRun: async (id) => {
    const { data: finalizedRow, error } = await supabase
      .from("payroll_runs")
      .update({ status: "FINALIZED" })
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error || !finalizedRow) return false;

    const { data: finalizedPayslips } = await supabase.from("payslips").select("*").eq("payroll_run_id", id);
    const finalizedById = new Map((finalizedPayslips || []).map((row) => [row.id, row]));
    set((s) => ({
      payslips: s.payslips.map((p) => (finalizedById.has(p.id) ? dbToPayslip(finalizedById.get(p.id), p.employee) : p)),
      payrollRuns: s.payrollRuns.map((r) =>
        r.id === id ? { ...r, status: "FINALIZED" as const } : r
      ),
    }));
    return true;
  },

  getPayslipsForRun: (runId) => {
    return get().payslips.filter((p) => p.payrollRunId === runId);
  },

  generatePayslipForEmployee: async (employeeId, month, year, companyId) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;

    const { employees, statutoryConfig, payrollRuns, payslips } = get();
    const emp = employees.find((e) => e.id === employeeId);
    if (!emp) return null;

    let run = payrollRuns.find((r) => r.month === month && r.year === year && r.companyId === companyId);
    if (!run) {
      const { data: runData, error } = await supabase
        .from("payroll_runs")
        .insert({ user_id: user.id, company_id: companyId, month, year, status: "DRAFT" } as any)
        .select()
        .single();
      if (error || !runData) return null;
      run = dbToPayrollRun(runData);
      set((s) => ({ payrollRuns: [...s.payrollRuns, run!] }));
    }

    const existing = payslips.find((p) => p.payrollRunId === run!.id && p.employeeId === employeeId);
    if (existing) return existing;

    // Compute overtime consistently with createPayrollRun (previously omitted here).
    let overtimePay = 0;
    if (statutoryConfig.attendanceOvertimeEnabled) {
      const threshold = statutoryConfig.overtimeHoursThreshold || 8;
      const multiplier = statutoryConfig.overtimeRateMultiplier || 1.5;
      const hoursMap = await fetchEmployeeOvertimeHours(companyId, month, year, threshold);
      overtimePay = computeOvertimePay(emp.basicSalary, hoursMap.get(employeeId) || 0, threshold, multiplier);
    }

    const result = calculatePayroll({ employee: emp, period: { month, year }, overtime: overtimePay }, statutoryConfig, perkesoTable);
    const { data: psData, error: psError } = await supabase.from("payslips").insert({
      user_id: user.id,
      company_id: companyId,
      payroll_run_id: run.id,
      employee_id: emp.id,
      earnings: result.earnings as any,
      deductions: result.deductions as any,
      employer_contributions: result.employerContributions as any,
      gross_pay: result.grossPay,
      total_deductions: result.totalDeductions,
      net_pay: result.netPay,
    } as any).select().single();

    if (psError || !psData) return null;
    const newPayslip = dbToPayslip(psData, emp);
    set((s) => ({ payslips: [...s.payslips, newPayslip] }));
    return newPayslip;
  },
}));
