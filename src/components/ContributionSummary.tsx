import { ageOnFirstOfMonth, type AgeSource } from "@/domain/age";
import { epfCategory, epfRates, type EpfCategory } from "@/domain/epf";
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

export function ContributionSummary({ employee }: { employee: AgeSource & Pick<Employee, "isPermanentResident"> }) {
  const statutoryConfig = usePayrollStore((s) => s.statutoryConfig);
  const today = new Date();
  const period = { month: today.getMonth() + 1, year: today.getFullYear() };
  const age = ageOnFirstOfMonth(employee, period);
  const category = epfCategory(employee, period);
  const rates = epfRates(category, statutoryConfig);
  const aged60 = age !== undefined && age >= 60;
  const employer =
    rates.epfEmployerRate === rates.epfEmployerRateAbove5k
      ? percent(rates.epfEmployerRate)
      : `${percent(rates.epfEmployerRate)} (${percent(rates.epfEmployerRateAbove5k)} above RM5,000)`;

  return (
    <div className="text-xs text-muted-foreground space-y-1 sm:col-span-2" role="status">
      <p>
        EPF this month: employee {percent(rates.epfEmployeeRate)}, employer {employer}. Group: {GROUP_LABELS[category]}.
      </p>
      <p>
        SOCSO: {aged60 ? "employer only" : "employee and employer"}. EIS:{" "}
        {aged60 || employee.isForeignWorker ? "not charged" : "employee and employer"}.
      </p>
      {age === undefined && (
        <p>
          {employee.isForeignWorker
            ? "Enter the date of birth so the age can be checked."
            : "Enter a full IC number so the age can be checked."}
        </p>
      )}
    </div>
  );
}
