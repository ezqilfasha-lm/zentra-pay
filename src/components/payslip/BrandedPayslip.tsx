import { accentPalette } from "@/domain/payslipDesign";
import { deductionLines, earningLines, employerLines, totalEmployerContributions, totalEmployerCost } from "@/domain/payslipLines";
import { CompanyLogo, employeeDetails, formatAmount, Lines, PAGE_STYLE, Row, type PayslipTemplateProps } from "./shared";

export function BrandedPayslip({ payslip, period, companyName, companyRegistration, companyAddress, design }: PayslipTemplateProps) {
  const { strong, tint, line } = accentPalette(design.accentColor);
  const muted = "#5c6370";
  const lineStyle = { padding: "10px 0", borderBottom: "1px solid #e6e8eb" };
  const totalStyle = { padding: "12px 0", fontWeight: 700, fontSize: 14 };
  const details = employeeDetails(payslip).filter(([label]) => label !== "Name");
  if (payslip.employee?.eisNumber) details.push(["EIS number", payslip.employee.eisNumber]);
  const employer = employerLines(payslip);

  const smallPair = (label: string, value: string, valueSize: number) => (
    <div key={label}>
      <div style={{ fontSize: 11.5, color: muted }}>{label}</div>
      <div style={{ fontSize: valueSize, fontWeight: 600, marginTop: 3 }}>{value}</div>
    </div>
  );

  return (
    <div style={{ ...PAGE_STYLE, color: "#1b1f27", fontSize: 13 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 24, backgroundColor: strong, color: "#ffffff", padding: "36px 48px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div style={{ backgroundColor: "#ffffff", borderRadius: 14, padding: design.logo ? 8 : 0, display: "flex", flexShrink: 0 }}>
            <CompanyLogo logo={design.logo} companyName={companyName} size={design.logo ? 50 : 64} style={{ color: strong }} />
          </div>
          <div>
            <div style={{ fontSize: 20, fontWeight: 700 }}>{companyName}</div>
            <div style={{ fontSize: 11.5, lineHeight: 1.6, marginTop: 3 }}>{companyRegistration}</div>
            <div style={{ fontSize: 11.5, lineHeight: 1.6, maxWidth: 350 }}>{companyAddress}</div>
          </div>
        </div>
        <div style={{ textAlign: "right", flexShrink: 0 }}>
          <div>Payslip</div>
          <div style={{ fontSize: 18, fontWeight: 600, marginTop: 3 }}>{period}</div>
        </div>
      </div>

      <div style={{ backgroundColor: tint, padding: "28px 48px" }}>
        <div style={{ fontSize: 14, color: "#444b57" }}>Take-home pay for {payslip.employee?.name}</div>
        <div style={{ fontSize: 42, fontWeight: 700, color: strong, marginTop: 4 }}>RM {formatAmount(payslip.netPay)}</div>
        <div style={{ color: "#444b57", marginTop: 4 }}>
          RM {formatAmount(payslip.grossPay)} earned, less RM {formatAmount(payslip.totalDeductions)} deducted
        </div>
      </div>

      <div style={{ padding: "30px 48px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "18px 24px" }}>
          {details.map(([label, value]) => smallPair(label, value, 13))}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 40, marginTop: 36 }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: strong, marginBottom: 6 }}>Earned</div>
            <Lines lines={earningLines(payslip)} style={lineStyle} />
            <Row label="Gross pay" value={formatAmount(payslip.grossPay)} style={totalStyle} />
          </div>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: strong, marginBottom: 6 }}>Deducted</div>
            <Lines lines={deductionLines(payslip)} style={lineStyle} />
            <Row label="Total deductions" value={formatAmount(payslip.totalDeductions)} style={totalStyle} />
          </div>
        </div>

        <div style={{ marginTop: 30, border: `1px solid ${line}`, borderRadius: 12 }}>
          <div style={{ padding: "18px 22px" }}>
            <div style={{ fontWeight: 700 }}>Your employer also paid</div>
            <div style={{ fontSize: 12, color: muted, marginTop: 2 }}>On top of your salary, not deducted from it</div>
            <div style={{ display: "grid", gridTemplateColumns: `repeat(${employer.length}, 1fr)`, gap: 24, marginTop: 14 }}>
              {employer.map(({ label, amount }) => smallPair(label, `RM ${formatAmount(amount)}`, 16))}
            </div>
          </div>
          {design.showEmployerCost && (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 24, backgroundColor: tint, borderRadius: "0 0 11px 11px", padding: "14px 22px" }}>
              <div>
                <div style={{ fontWeight: 700 }}>Total employer cost</div>
                <div style={{ fontSize: 12, color: "#444b57", marginTop: 2 }}>
                  RM {formatAmount(payslip.grossPay)} gross pay + RM {formatAmount(totalEmployerContributions(payslip))} contributions
                </div>
              </div>
              <div style={{ fontSize: 20, fontWeight: 700, color: strong, whiteSpace: "nowrap" }}>RM {formatAmount(totalEmployerCost(payslip))}</div>
            </div>
          )}
        </div>

        <div style={{ marginTop: 30, fontSize: 10.5, lineHeight: 1.6, color: muted }}>
          This is a computer-generated payslip. No signature is required. All amounts are in RM. Ref: {payslip.id}
        </div>
      </div>
    </div>
  );
}
