import type { ComponentType } from "react";
import type { Payslip } from "@/domain/types";
import { defaultPayslipDesign, type PayslipDesign, type PayslipTemplate } from "@/domain/payslipDesign";
import type { YearToDate } from "@/domain/payslipLines";
import { BrandedPayslip } from "@/components/payslip/BrandedPayslip";
import { ClassicPayslip } from "@/components/payslip/ClassicPayslip";
import { SimplePayslip } from "@/components/payslip/SimplePayslip";
import type { PayslipTemplateProps } from "@/components/payslip/shared";

interface PayslipDocumentProps {
  payslip: Payslip;
  month: number;
  year: number;
  companyName?: string;
  companyRegistration?: string;
  companyAddress?: string;
  design?: PayslipDesign;
  yearToDate?: YearToDate | null;
}

const monthNames = ["", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const templates: Record<PayslipTemplate, ComponentType<PayslipTemplateProps>> = {
  classic: ClassicPayslip,
  simple: SimplePayslip,
  branded: BrandedPayslip,
};

export function PayslipDocument({ payslip, month, year, companyName = "", companyRegistration = "", companyAddress = "", design = defaultPayslipDesign, yearToDate = null }: PayslipDocumentProps) {
  const Template = templates[design.template];
  return (
    <Template
      payslip={payslip}
      period={`${monthNames[month]} ${year}`}
      companyName={companyName}
      companyRegistration={companyRegistration}
      companyAddress={companyAddress}
      design={design}
      yearToDate={yearToDate}
    />
  );
}
