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

  const baseGross =
    earnings.basicSalary + earnings.allowances + earnings.overtime + earnings.bonus + earnings.commissions;

  // Statutory base includes only statutory-affecting custom earnings
  const statutoryGross = baseGross + statutoryCustomEarnings;
  // Total gross includes all custom earnings
  const grossPay = baseGross + statutoryCustomEarnings + nonStatutoryCustomEarnings;

  // EPF Calculation — on EPF wages (basic + allowances + OT + bonus + commissions +
  // statutory-affecting custom earnings), per KWSP's definition of "wages".
  // Per the EPF Third Schedule, contributions for wages <= RM20,000 carry no sen and
  // are rounded UP to the next whole ringgit; above RM20,000 the exact percentage
  // applies. (The Third Schedule's RM20 wage-banding is not separately modelled, which
  // is immaterial for whole-ringgit wages — see issue #11.)
  const epfEmployerRate = statutoryGross <= 5000 ? config.epfEmployerRate : config.epfEmployerRateAbove5k;
  const epfEmployee = roundEpf(statutoryGross * config.epfEmployeeRate, statutoryGross);
  const epfEmployer = roundEpf(statutoryGross * epfEmployerRate, statutoryGross);

  // SOCSO Calculation (wage band lookup on statutory gross)
  const socsoResult = calculateSocso(statutoryGross, socsoTable);

  // EIS Calculation (on statutory gross)
  const eisWage = Math.min(statutoryGross, config.eisWageCap);
  const eisEmployee = Math.round(eisWage * config.eisEmployeeRate * 100) / 100;
  const eisEmployer = Math.round(eisWage * config.eisEmployerRate * 100) / 100;

  // PCB (progressive on annual chargeable income after standard reliefs)
  const pcb = config.pcbEnabled ? calculatePCB(statutoryGross, epfEmployee) : 0;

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

// EPF rounding: for wages <= RM20,000 the contribution is rounded UP to the next
// whole ringgit (EPF Third Schedule — no sen); above RM20,000 the exact amount (2dp).
function roundEpf(amount: number, epfWage: number): number {
  if (epfWage <= 20000) {
    return Math.ceil(amount - 1e-9);
  }
  return Math.round(amount * 100) / 100;
}

function calculateSocso(
  wage: number,
  table: SocsoWageBand[],
): { employeeContribution: number; employerContribution: number } {
  // No wages → no contribution (the official schedule's lowest band starts at RM0.01).
  if (wage <= 0) {
    return { employeeContribution: 0, employerContribution: 0 };
  }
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

// ⚠️ ESTIMATE — improved, but still not the official cumulative LHDN MTD. It annualises
// the month's statutory gross, subtracts the standard individual reliefs (personal
// RM9,000 + EPF employee contribution capped at RM4,000), applies the current resident
// individual tax brackets, then divides by 12. It does NOT model marital category /
// spouse / child reliefs, other reliefs, the RM400 rebate, or the cumulative
// year-to-date MTD method — so it still differs from statutory PCB and is surfaced to
// users labelled "(estimate)". Verify against the LHDN MTD schedule (issue #11).
function calculatePCB(monthlyGross: number, monthlyEpfEmployee: number): number {
  const PERSONAL_RELIEF = 9000;
  const EPF_RELIEF_CAP = 4000;

  const annualGross = monthlyGross * 12;
  const epfRelief = Math.min(monthlyEpfEmployee * 12, EPF_RELIEF_CAP);
  const chargeable = Math.max(0, annualGross - PERSONAL_RELIEF - epfRelief);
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

  let remaining = chargeable;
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
