import { ageOnFirstOfMonth, type AgeSource } from "./age";
import type { Employee, PayrollPeriod, StatutoryConfig } from "./types";

export type EpfCategory =
  | "standard"
  | "citizen60"
  | "permanentResident60"
  | "nonCitizen"
  | "nonCitizenBeforeMandate"
  | "age75";

type EpfEmployee = AgeSource & Pick<Employee, "isPermanentResident">;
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
  const age = ageOnFirstOfMonth(employee, period) ?? 0;
  if (age >= 75) return "age75";
  if (employee.isForeignWorker) {
    return monthIndex(period) >= monthIndex(NON_CITIZEN_START) ? "nonCitizen" : "nonCitizenBeforeMandate";
  }
  if (age < 60) return "standard";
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
