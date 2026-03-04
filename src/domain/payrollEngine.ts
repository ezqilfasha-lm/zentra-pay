import type {
  Employee,
  StatutoryConfig,
  SocsoWageBand,
  PayslipEarnings,
  PayslipDeductions,
  PayslipEmployerContributions,
  CustomPayItem,
} from "./types";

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
  socsoTable: SocsoWageBand[],
): PayrollResult {
  const customItems = (input.employee.customPayItems || []).filter((i) => i.active);

  // Resolve custom earnings
  const customEarnings = customItems
    .filter((i) => i.type === "earning")
    .map((i) => ({
      name: i.name,
      amount: resolveAmount(i, input.employee.basicSalary),
    }));

  // Resolve custom deductions
  const customDeductions = customItems
    .filter((i) => i.type === "deduction")
    .map((i) => ({
      name: i.name,
      amount: resolveAmount(i, input.employee.basicSalary),
    }));

  // Statutory custom amounts (affect EPF/SOCSO/EIS/PCB base)
  const statutoryCustomEarnings = customItems
    .filter((i) => i.type === "earning" && i.affectsStatutory)
    .reduce((sum, i) => sum + resolveAmount(i, input.employee.basicSalary), 0);

  const nonStatutoryCustomEarnings = customItems
    .filter((i) => i.type === "earning" && !i.affectsStatutory)
    .reduce((sum, i) => sum + resolveAmount(i, input.employee.basicSalary), 0);

  const earnings: PayslipEarnings = {
    basicSalary: input.employee.basicSalary,
    allowances: input.employee.allowances || 0,
    overtime: input.overtime || 0,
    bonus: input.bonus || 0,
    commissions: input.commissions || 0,
    customEarnings: customEarnings.length > 0 ? customEarnings : undefined,
  };

  const baseGross = earnings.basicSalary + earnings.overtime + earnings.bonus + earnings.commissions;
  // earnings.basicSalary +
  //   earnings.allowances +
  //   earnings.overtime +
  //   earnings.bonus +
  //   earnings.commissions;

  // Statutory base includes only statutory-affecting custom earnings
  const statutoryGross = baseGross + statutoryCustomEarnings;
  // Total gross includes all custom earnings
  const grossPay = baseGross + statutoryCustomEarnings + nonStatutoryCustomEarnings;

  // EPF Calculation (on statutory gross)
  const epfEmployee = Math.round(statutoryGross * config.epfEmployeeRate * 100) / 100;
  const epfEmployerRate = statutoryGross <= 5000 ? config.epfEmployerRate : config.epfEmployerRateAbove5k;
  const epfEmployer = Math.round(statutoryGross * epfEmployerRate * 100) / 100;

  // SOCSO Calculation (wage band lookup on statutory gross)
  const socsoResult = calculateSocso(statutoryGross, socsoTable);

  // EIS Calculation (on statutory gross)
  const eisWage = Math.min(statutoryGross, config.eisWageCap);
  const eisEmployee = Math.round(eisWage * config.eisEmployeeRate * 100) / 100;
  const eisEmployer = Math.round(eisWage * config.eisEmployerRate * 100) / 100;

  // PCB (simplified progressive on statutory gross)
  const pcb = config.pcbEnabled ? calculatePCB(statutoryGross) : 0;

  // Resolve custom deduction amounts
  const statutoryCustomDeductions = customItems
    .filter((i) => i.type === "deduction" && i.affectsStatutory)
    .reduce((sum, i) => sum + resolveAmount(i, input.employee.basicSalary), 0);
  const nonStatutoryCustomDeductions = customItems
    .filter((i) => i.type === "deduction" && !i.affectsStatutory)
    .reduce((sum, i) => sum + resolveAmount(i, input.employee.basicSalary), 0);
  const totalCustomDeductions = statutoryCustomDeductions + nonStatutoryCustomDeductions;

  const deductions: PayslipDeductions = {
    epfEmployee,
    socsoEmployee: socsoResult.employeeContribution,
    eisEmployee,
    pcb,
    customDeductions: customDeductions.length > 0 ? customDeductions : undefined,
  };

  const employerContributions: PayslipEmployerContributions = {
    epfEmployer,
    socsoEmployer: socsoResult.employerContribution,
    eisEmployer,
  };

  const totalDeductions =
    deductions.epfEmployee + deductions.socsoEmployee + deductions.eisEmployee + deductions.pcb + totalCustomDeductions;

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

function resolveAmount(item: CustomPayItem, basicSalary: number): number {
  if (item.frequency === "percentage") {
    return Math.round(basicSalary * (item.amount / 100) * 100) / 100;
  }
  return item.amount;
}

function calculateSocso(
  wage: number,
  table: SocsoWageBand[],
): { employeeContribution: number; employerContribution: number } {
  const band = table.find((b) => wage >= b.minWage && wage <= b.maxWage);
  if (!band) {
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
    { limit: Infinity, rate: 0.3 },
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

  return Math.round((tax / 12) * 100) / 100;
}
