import type {
  Employee,
  Company,
  User,
  PayrollRun,
  Payslip,
  StatutoryConfig,
  CustomPayItem,
  PayslipEarnings,
  PayslipDeductions,
  PayslipEmployerContributions,
  PayrollPeriod,
} from "@/domain/types";

let idCounter = 0;
const nextId = (prefix = "test") => `${prefix}-${++idCounter}`;

export function resetIdCounter() {
  idCounter = 0;
}

// ─── Employee Factory ────────────────────────────────────────────────
export function createEmployee(overrides: Partial<Employee> = {}): Employee {
  return {
    id: nextId("emp"),
    companyId: "comp-test",
    name: "Test Employee",
    icNumber: "900101-10-1234",
    position: "Staff",
    taxNumber: "TAX-001",
    epfNumber: "EPF-001",
    socsoNumber: "SOC-001",
    eisNumber: "EIS-001",
    basicSalary: 3000,
    allowances: 500,
    dateJoined: "2024-01-01",
    status: "ACTIVE",
    createdAt: "2024-01-01",
    ...overrides,
  };
}

export function createMinWageEmployee(overrides: Partial<Employee> = {}): Employee {
  return createEmployee({ basicSalary: 1500, allowances: 0, name: "Min Wage Employee", ...overrides });
}

export function createHighSalaryEmployee(overrides: Partial<Employee> = {}): Employee {
  return createEmployee({ basicSalary: 15000, allowances: 2000, name: "High Salary Employee", ...overrides });
}

export function createInactiveEmployee(overrides: Partial<Employee> = {}): Employee {
  return createEmployee({ status: "INACTIVE", name: "Inactive Employee", ...overrides });
}

export function createEmployeeWithCustomItems(
  items: CustomPayItem[],
  overrides: Partial<Employee> = {}
): Employee {
  return createEmployee({ customPayItems: items, ...overrides });
}

// ─── Custom Pay Item Factory ─────────────────────────────────────────
export function createCustomPayItem(overrides: Partial<CustomPayItem> = {}): CustomPayItem {
  return {
    id: nextId("ci"),
    name: "Custom Item",
    type: "earning",
    frequency: "fixed",
    amount: 100,
    affectsStatutory: false,
    active: true,
    ...overrides,
  };
}

// ─── Company Factory ─────────────────────────────────────────────────
export function createCompany(overrides: Partial<Company> = {}): Company {
  return {
    id: nextId("comp"),
    name: "Test Company Sdn Bhd",
    registrationNumber: "123456-X",
    address: "123 Test Street, KL",
    createdAt: "2024-01-01",
    ...overrides,
  };
}

// ─── User Factory ────────────────────────────────────────────────────
export function createUser(overrides: Partial<User> = {}): User {
  return {
    id: nextId("user"),
    companyId: "comp-test",
    name: "Test User",
    email: "test@example.com",
    role: "ADMIN",
    createdAt: "2024-01-01",
    ...overrides,
  };
}

// ─── PayrollRun Factory ──────────────────────────────────────────────
export function createPayrollRun(overrides: Partial<PayrollRun> = {}): PayrollRun {
  return {
    id: nextId("pr"),
    companyId: "comp-test",
    month: 3,
    year: 2026,
    status: "DRAFT",
    createdAt: "2026-03-01",
    ...overrides,
  };
}

// ─── Payslip Factory ─────────────────────────────────────────────────
export function createPayslip(overrides: Partial<Payslip> = {}): Payslip {
  return {
    id: nextId("ps"),
    payrollRunId: "pr-001",
    employeeId: "emp-001",
    earnings: createEarnings(),
    deductions: createDeductions(),
    employerContributions: createEmployerContributions(),
    grossPay: 3500,
    totalDeductions: 450,
    netPay: 3050,
    createdAt: "2026-03-01",
    ...overrides,
  };
}

export function createEarnings(overrides: Partial<PayslipEarnings> = {}): PayslipEarnings {
  return {
    basicSalary: 3000,
    allowances: 500,
    overtime: 0,
    bonus: 0,
    commissions: 0,
    ...overrides,
  };
}

export function createDeductions(overrides: Partial<PayslipDeductions> = {}): PayslipDeductions {
  return {
    epfEmployee: 330,
    socsoEmployee: 9.8,
    eisEmployee: 6,
    pcb: 55,
    ...overrides,
  };
}

export function createEmployerContributions(
  overrides: Partial<PayslipEmployerContributions> = {}
): PayslipEmployerContributions {
  return {
    epfEmployer: 390,
    socsoEmployer: 34.6,
    eisEmployer: 6,
    ...overrides,
  };
}

export const SKBBK_PERIOD: PayrollPeriod = { month: 7, year: 2026 };
export const PRE_SKBBK_PERIOD: PayrollPeriod = { month: 5, year: 2026 };

// ─── StatutoryConfig Factory ─────────────────────────────────────────
export function createStatutoryConfig(overrides: Partial<StatutoryConfig> = {}): StatutoryConfig {
  return {
    companyId: "comp-test",
    epfEmployeeRate: 0.11,
    epfEmployerRate: 0.13,
    epfEmployerRateAbove5k: 0.12,
    pcbEnabled: true,
    ...overrides,
  };
}

// ─── DB Row Factories (for store mapper testing) ─────────────────────
export function createDbEmployeeRow(overrides: Record<string, any> = {}) {
  return {
    id: nextId("emp"),
    company_id: "comp-test",
    user_id: "user-test",
    name: "Test Employee",
    email: null,
    ic_number: "900101-10-1234",
    position: "Staff",
    tax_number: "TAX-001",
    epf_number: "EPF-001",
    socso_number: "SOC-001",
    eis_number: "EIS-001",
    basic_salary: 3000,
    allowances: 500,
    date_joined: "2024-01-01",
    status: "ACTIVE",
    custom_pay_items: [],
    created_at: "2024-01-01T00:00:00Z",
    updated_at: "2024-01-01T00:00:00Z",
    ...overrides,
  };
}

export function createDbPayrollRunRow(overrides: Record<string, any> = {}) {
  return {
    id: nextId("pr"),
    company_id: "comp-test",
    user_id: "user-test",
    month: 3,
    year: 2026,
    status: "DRAFT",
    created_at: "2026-03-01T00:00:00Z",
    ...overrides,
  };
}

export function createDbPayslipRow(overrides: Record<string, any> = {}) {
  return {
    id: nextId("ps"),
    payroll_run_id: "pr-001",
    employee_id: "emp-001",
    user_id: "user-test",
    company_id: "comp-test",
    earnings: { basicSalary: 3000, allowances: 500, overtime: 0, bonus: 0, commissions: 0 },
    deductions: { epfEmployee: 330, socsoEmployee: 9.8, eisEmployee: 6, pcb: 55 },
    employer_contributions: { epfEmployer: 390, socsoEmployer: 34.6, eisEmployer: 6 },
    gross_pay: 3500,
    total_deductions: 400.8,
    net_pay: 3099.2,
    created_at: "2026-03-01T00:00:00Z",
    ...overrides,
  };
}

// ─── Module Permission Factories ─────────────────────────────────────
export function createModulePermissions(overrides: Record<string, boolean> = {}) {
  return {
    employees: true,
    payroll: true,
    payslips: true,
    settings: true,
    attendance: true,
    leave: true,
    announcements: true,
    ...overrides,
  };
}
