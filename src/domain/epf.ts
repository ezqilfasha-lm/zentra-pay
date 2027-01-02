import type { Employee, PayrollPeriod, StatutoryConfig } from "./types";

export type EpfCategory =
  | "standard"
  | "citizen60"
  | "permanentResident60"
  | "nonCitizen"
  | "nonCitizenBeforeMandate"
  | "age75";

type EpfEmployee = Pick<Employee, "icNumber" | "isForeignWorker" | "isPermanentResident">;
type EpfRates = Pick<StatutoryConfig, "epfEmployeeRate" | "epfEmployerRate" | "epfEmployerRateAbove5k">;

// Sources: non-citizens, Act A1760 (EPF Act 1991, Third Schedule Part F); aged 60 and over,
// Third Schedule Parts C and E as published by MIDA.
const FIXED_RATES: Record<Exclude<EpfCategory, "standard">, EpfRates> = {
  citizen60: { epfEmployeeRate: 0, epfEmployerRate: 0.04, epfEmployerRateAbove5k: 0.04 },
  permanentResident60: { epfEmployeeRate: 0.055, epfEmployerRate: 0.065, epfEmployerRateAbove5k: 0.06 },
  nonCitizen: { epfEmployeeRate: 0.02, epfEmployerRate: 0.02, epfEmployerRateAbove5k: 0.02 },
  nonCitizenBeforeMandate: { epfEmployeeRate: 0, epfEmployerRate: 0, epfEmployerRateAbove5k: 0 },
  age75: { epfEmployeeRate: 0, epfEmployerRate: 0, epfEmployerRateAbove5k: 0 },
};

const NON_CITIZEN_START: PayrollPeriod = { month: 10, year: 2025 };

export function epfCategory(employee: EpfEmployee, period: PayrollPeriod): EpfCategory {
  if (employee.isForeignWorker) {
    return monthIndex(period) >= monthIndex(NON_CITIZEN_START) ? "nonCitizen" : "nonCitizenBeforeMandate";
  }
  const age = ageOnFirstOfMonth(employee.icNumber, period);
  if (age === undefined || age < 60) return "standard";
  if (age >= 75) return "age75";
  return employee.isPermanentResident ? "permanentResident60" : "citizen60";
}

export function epfRates(category: EpfCategory, config: StatutoryConfig): EpfRates {
  return category === "standard" ? config : FIXED_RATES[category];
}

export function calculateEpf(
  wage: number,
  employee: EpfEmployee,
  period: PayrollPeriod,
  config: StatutoryConfig,
): { epfEmployee: number; epfEmployer: number } {
  const category = epfCategory(employee, period);
  const rates = epfRates(category, config);
  const chargeableWage = category === "nonCitizen" ? wage : topOfWageBand(wage);
  return {
    epfEmployee: roundUp(chargeableWage * rates.epfEmployeeRate),
    epfEmployer: roundUp(chargeableWage * (wage <= 5000 ? rates.epfEmployerRate : rates.epfEmployerRateAbove5k)),
  };
}

// KWSP does not publish which month's wages a new rate starts from. Using the age on the 1st keeps
// the old rate for the birthday month, so a wrong guess overpays instead of underpaying.
export function ageOnFirstOfMonth(icNumber: string, period: PayrollPeriod): number | undefined {
  const match = /^(\d{2})(\d{2})(\d{2})-?\d{2}-?\d{4}$/.exec(icNumber.trim());
  if (!match) return undefined;
  const [yearOfCentury, month, day] = match.slice(1).map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) return undefined;
  const century = 2000 + yearOfCentury > period.year ? 1900 : 2000;
  const hadBirthday = month < period.month || (month === period.month && day === 1);
  return period.year - (century + yearOfCentury) - (hadBirthday ? 0 : 1);
}

function monthIndex({ month, year }: PayrollPeriod): number {
  return year * 12 + month;
}

// EPF Third Schedule: contributions are set per wage band (RM20 wide up to RM5,000, RM100 wide
// up to RM20,000), not on the exact wage. Above RM20,000 the exact wage applies.
function topOfWageBand(wage: number): number {
  const bandWidth = wage <= 5000 ? 20 : 100;
  return wage <= 20000 ? roundUp(wage / bandWidth) * bandWidth : wage;
}

function roundUp(value: number): number {
  return Math.ceil(value - 1e-9) || 0;
}
