import { ageOnFirstOfMonth, epfCategory, epfRates, type EpfCategory } from "@/domain/epf";
import type { Employee } from "@/domain/types";
import { usePayrollStore } from "@/stores/payrollStore";

const GROUP_LABELS: Record<EpfCategory, string> = {
  standard: "under 60",
  citizen60: "citizen aged 60 or over",
  permanentResident60: "permanent resident aged 60 or over",
  nonCitizen: "foreign worker",
  nonCitizenBeforeMandate: "foreign worker",
  age75: "aged 75 or over, not mandatory",
};

const percent = (rate: number) => `${Number((rate * 100).toFixed(2))}%`;

export function EpfRateSummary({
  employee,
}: {
  employee: Pick<Employee, "icNumber" | "isForeignWorker" | "isPermanentResident">;
}) {
  const statutoryConfig = usePayrollStore((s) => s.statutoryConfig);
  const today = new Date();
  const period = { month: today.getMonth() + 1, year: today.getFullYear() };
  const ageUnknown = !employee.isForeignWorker && ageOnFirstOfMonth(employee.icNumber, period) === undefined;
  const category = epfCategory(employee, period);
  const rates = epfRates(category, statutoryConfig);
  const employer =
    rates.epfEmployerRate === rates.epfEmployerRateAbove5k
      ? percent(rates.epfEmployerRate)
      : `${percent(rates.epfEmployerRate)} (${percent(rates.epfEmployerRateAbove5k)} above RM5,000)`;

  return (
    <p className="text-xs text-muted-foreground sm:col-span-2" role="status">
      EPF this month: employee {percent(rates.epfEmployeeRate)}, employer {employer}.{" "}
      {ageUnknown ? "Enter a full IC number so the age can be checked." : `Group: ${GROUP_LABELS[category]}.`}
    </p>
  );
}
