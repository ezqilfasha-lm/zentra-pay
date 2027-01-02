import type { Employee, PayrollPeriod } from "./types";

export type AgeSource = Pick<Employee, "icNumber" | "isForeignWorker" | "dateOfBirth">;

// KWSP and PERKESO do not publish which month's contributions change after a birthday. Using the
// age on the 1st keeps the old rates for the birthday month, so a wrong guess overpays instead of
// underpaying.
export function ageOnFirstOfMonth(employee: AgeSource, period: PayrollPeriod): number | undefined {
  const born = employee.isForeignWorker ? parseDate(employee.dateOfBirth) : parseIcNumber(employee.icNumber, period);
  if (!born) return undefined;
  const hadBirthday = born.month < period.month || (born.month === period.month && born.day === 1);
  return period.year - born.year - (hadBirthday ? 0 : 1);
}

interface BirthDate {
  year: number;
  month: number;
  day: number;
}

function parseDate(date: string | undefined): BirthDate | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date ?? "");
  return match ? validDate(Number(match[1]), Number(match[2]), Number(match[3])) : undefined;
}

function parseIcNumber(icNumber: string, period: PayrollPeriod): BirthDate | undefined {
  const match = /^(\d{2})(\d{2})(\d{2})-?\d{2}-?\d{4}$/.exec(icNumber.trim());
  if (!match) return undefined;
  const yearOfCentury = Number(match[1]);
  const century = 2000 + yearOfCentury > period.year ? 1900 : 2000;
  return validDate(century + yearOfCentury, Number(match[2]), Number(match[3]));
}

function validDate(year: number, month: number, day: number): BirthDate | undefined {
  return month >= 1 && month <= 12 && day >= 1 && day <= 31 ? { year, month, day } : undefined;
}
