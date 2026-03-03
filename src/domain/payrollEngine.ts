import type { Employee, StatutoryConfig, SocsoWageBand, PayslipEarnings, PayslipDeductions, PayslipEmployerContributions } from "./types";

interface PayrollInput {
  employee: Employee;
  overtime?: number;
  bonus?: number;
  commissions?: number;
}

interface PayrollResult {
  earnings: PayslipEarnings;
  deductions: PayslipDeductions;
  employerContributions: PayslipEmployerContributions;
  grossPay: number;
  totalDeductions: number;
  netPay: number;
}

// Pure functional payroll calculation
export function calculatePayroll(
  input: PayrollInput,
  config: StatutoryConfig,
  socsoTable: SocsoWageBand[]
): PayrollResult {
  const earnings: PayslipEarnings = {
    basicSalary: input.employee.basicSalary,
    allowances: input.employee.allowances || 0,
    overtime: input.overtime || 0,
    bonus: input.bonus || 0,
    commissions: input.commissions || 0,
  };

  const grossPay =
    earnings.basicSalary +
    earnings.allowances +
    earnings.overtime +
    earnings.bonus +
    earnings.commissions;

  // EPF Calculation
  const epfEmployee = Math.round(grossPay * config.epfEmployeeRate * 100) / 100;
  const epfEmployerRate =
    grossPay <= 5000 ? config.epfEmployerRate : config.epfEmployerRateAbove5k;
  const epfEmployer = Math.round(grossPay * epfEmployerRate * 100) / 100;

  // SOCSO Calculation (wage band lookup)
  const socsoResult = calculateSocso(grossPay, socsoTable);

  // EIS Calculation
  const eisWage = Math.min(grossPay, config.eisWageCap);
  const eisEmployee = Math.round(eisWage * config.eisEmployeeRate * 100) / 100;
  const eisEmployer = Math.round(eisWage * config.eisEmployerRate * 100) / 100;

  // PCB (simplified progressive)
  const pcb = config.pcbEnabled ? calculatePCB(grossPay) : 0;

  const deductions: PayslipDeductions = {
    epfEmployee,
    socsoEmployee: socsoResult.employeeContribution,
    eisEmployee,
    pcb,
  };

  const employerContributions: PayslipEmployerContributions = {
    epfEmployer,
    socsoEmployer: socsoResult.employerContribution,
    eisEmployer,
  };

  const totalDeductions =
    deductions.epfEmployee +
    deductions.socsoEmployee +
    deductions.eisEmployee +
    deductions.pcb;

  const netPay = Math.round((grossPay - totalDeductions) * 100) / 100;

  return {
    earnings,
    deductions,
    employerContributions,
    grossPay,
    totalDeductions,
    netPay,
  };
}

function calculateSocso(
  wage: number,
  table: SocsoWageBand[]
): { employeeContribution: number; employerContribution: number } {
  const band = table.find((b) => wage >= b.minWage && wage <= b.maxWage);
  if (!band) {
    // Use last band if wage exceeds all bands
    const lastBand = table[table.length - 1];
    return {
      employeeContribution: lastBand?.employeeContribution || 0,
      employerContribution: lastBand?.employerContribution || 0,
    };
  }
  return {
    employeeContribution: band.employeeContribution,
    employerContribution: band.employerContribution,
  };
}

// Simplified Malaysian progressive tax (monthly)
function calculatePCB(monthlyGross: number): number {
  const annual = monthlyGross * 12;
  let tax = 0;

  // Malaysian tax brackets (simplified 2024)
  const brackets = [
    { limit: 5000, rate: 0 },
    { limit: 20000, rate: 0.01 },
    { limit: 35000, rate: 0.03 },
    { limit: 50000, rate: 0.06 },
    { limit: 70000, rate: 0.11 },
    { limit: 100000, rate: 0.19 },
    { limit: 400000, rate: 0.25 },
    { limit: 600000, rate: 0.26 },
    { limit: 2000000, rate: 0.28 },
    { limit: Infinity, rate: 0.30 },
  ];

  let remaining = annual;
  let prevLimit = 0;

  for (const bracket of brackets) {
    const taxable = Math.min(remaining, bracket.limit - prevLimit);
    if (taxable <= 0) break;
    tax += taxable * bracket.rate;
    remaining -= taxable;
    prevLimit = bracket.limit;
  }

  // Monthly PCB
  return Math.round((tax / 12) * 100) / 100;
}
