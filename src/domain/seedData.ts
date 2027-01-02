import type { Company, User, Employee, StatutoryConfig, PerkesoWageBand, PayrollRun, Payslip } from "./types";
import { calculatePayroll } from "./payrollEngine";

export const demoCompany: Company = {
  id: "comp-001",
  name: "Poliklinik Perdana",
  registrationNumber: "1234567-X",
  address: "No. 15, Jalan Bukit Bintang, 55100 Kuala Lumpur, Malaysia",
  logoUrl: undefined,
  createdAt: "2024-01-15",
};

export const demoUser: User = {
  id: "user-001",
  companyId: "comp-001",
  name: "Ahmad Razak",
  email: "ahmad@poliklinikperdana.com",
  role: "ADMIN",
  createdAt: "2024-01-15",
};

export const demoEmployees: Employee[] = [
  {
    id: "emp-001",
    companyId: "comp-001",
    name: "Dr. Siti Aminah",
    icNumber: "850612-10-5234",
    position: "General Practitioner",
    taxNumber: "SG10234567080",
    epfNumber: "EPF-12345",
    socsoNumber: "SOC-12345",
    eisNumber: "EIS-12345",
    basicSalary: 8500,
    allowances: 1500,
    dateJoined: "2022-03-01",
    status: "ACTIVE",
    createdAt: "2024-01-15",
  },
  {
    id: "emp-002",
    companyId: "comp-001",
    name: "Nurul Aisyah binti Hassan",
    icNumber: "900415-14-6789",
    position: "Clinic Nurse",
    taxNumber: "SG10234567081",
    epfNumber: "EPF-12346",
    socsoNumber: "SOC-12346",
    eisNumber: "EIS-12346",
    basicSalary: 3200,
    allowances: 400,
    dateJoined: "2023-01-10",
    status: "ACTIVE",
    createdAt: "2024-01-15",
  },
  {
    id: "emp-003",
    companyId: "comp-001",
    name: "Raj Kumar a/l Subramaniam",
    icNumber: "880923-08-4321",
    position: "Pharmacist",
    taxNumber: "SG10234567082",
    epfNumber: "EPF-12347",
    socsoNumber: "SOC-12347",
    eisNumber: "EIS-12347",
    basicSalary: 5500,
    allowances: 800,
    dateJoined: "2022-06-15",
    status: "ACTIVE",
    createdAt: "2024-01-15",
  },
  {
    id: "emp-004",
    companyId: "comp-001",
    name: "Lim Wei Ling",
    icNumber: "950301-10-1234",
    position: "Receptionist",
    taxNumber: "SG10234567083",
    epfNumber: "EPF-12348",
    socsoNumber: "SOC-12348",
    eisNumber: "EIS-12348",
    basicSalary: 2200,
    allowances: 300,
    dateJoined: "2023-06-01",
    status: "ACTIVE",
    createdAt: "2024-01-15",
  },
  {
    id: "emp-005",
    companyId: "comp-001",
    name: "Mohd Faizal bin Abdullah",
    icNumber: "870714-02-9876",
    position: "Lab Technician",
    taxNumber: "SG10234567084",
    epfNumber: "EPF-12349",
    socsoNumber: "SOC-12349",
    eisNumber: "EIS-12349",
    basicSalary: 3800,
    allowances: 500,
    dateJoined: "2023-03-20",
    status: "ACTIVE",
    createdAt: "2024-01-15",
  },
];

export const defaultStatutoryConfig: StatutoryConfig = {
  companyId: "comp-001",
  epfEmployeeRate: 0.11,
  epfEmployerRate: 0.13,
  epfEmployerRateAbove5k: 0.12,
  pcbEnabled: true,
};

// PERKESO contribution schedules, one row per monthly wage band (RM6,000 ceiling since
// 1 October 2024).
//
// Sources, both official PERKESO publications (retrieved 2026-12-11):
//   • SOCSO first and second category + Lindung 24 Jam (SKBBK), effective 1 June 2026 — Appendix 1 of
//     "FAQ: Text File Format for Employee Contributions"
//     perkeso.gov.my/images/lindung/lindung-24-jam/FAQ_TextFileFormat_EN.pdf
//   • EIS — "Rate of Contribution Employment Insurance System (Act 800)"
//     perkeso.gov.my/images/dokumen/151124-Rate%20Contribution%20ACT%20800.pdf
//
// socsoEmployerFrom60 is the second category, where the employee pays no SOCSO. Not modelled:
// second-category employees aged 55 to 59 who never contributed before, and the higher SKBBK
// schedules due from June 2028 and June 2031.
export const perkesoTable: PerkesoWageBand[] = [
  { maxWage: 30, socsoEmployee: 0.10, socsoEmployer: 0.40, socsoEmployerFrom60: 0.30, skbbkEmployee: 0.20, eisEachSide: 0.05 },
  { maxWage: 50, socsoEmployee: 0.20, socsoEmployer: 0.70, socsoEmployerFrom60: 0.50, skbbkEmployee: 0.30, eisEachSide: 0.10 },
  { maxWage: 70, socsoEmployee: 0.30, socsoEmployer: 1.10, socsoEmployerFrom60: 0.80, skbbkEmployee: 0.50, eisEachSide: 0.15 },
  { maxWage: 100, socsoEmployee: 0.40, socsoEmployer: 1.50, socsoEmployerFrom60: 1.10, skbbkEmployee: 0.65, eisEachSide: 0.20 },
  { maxWage: 140, socsoEmployee: 0.60, socsoEmployer: 2.10, socsoEmployerFrom60: 1.50, skbbkEmployee: 0.90, eisEachSide: 0.25 },
  { maxWage: 200, socsoEmployee: 0.85, socsoEmployer: 2.95, socsoEmployerFrom60: 2.10, skbbkEmployee: 1.25, eisEachSide: 0.35 },
  { maxWage: 300, socsoEmployee: 1.25, socsoEmployer: 4.35, socsoEmployerFrom60: 3.10, skbbkEmployee: 1.85, eisEachSide: 0.50 },
  { maxWage: 400, socsoEmployee: 1.75, socsoEmployer: 6.15, socsoEmployerFrom60: 4.40, skbbkEmployee: 2.65, eisEachSide: 0.70 },
  { maxWage: 500, socsoEmployee: 2.25, socsoEmployer: 7.85, socsoEmployerFrom60: 5.60, skbbkEmployee: 3.35, eisEachSide: 0.90 },
  { maxWage: 600, socsoEmployee: 2.75, socsoEmployer: 9.65, socsoEmployerFrom60: 6.90, skbbkEmployee: 4.15, eisEachSide: 1.10 },
  { maxWage: 700, socsoEmployee: 3.25, socsoEmployer: 11.35, socsoEmployerFrom60: 8.10, skbbkEmployee: 4.85, eisEachSide: 1.30 },
  { maxWage: 800, socsoEmployee: 3.75, socsoEmployer: 13.15, socsoEmployerFrom60: 9.40, skbbkEmployee: 5.65, eisEachSide: 1.50 },
  { maxWage: 900, socsoEmployee: 4.25, socsoEmployer: 14.85, socsoEmployerFrom60: 10.60, skbbkEmployee: 6.35, eisEachSide: 1.70 },
  { maxWage: 1000, socsoEmployee: 4.75, socsoEmployer: 16.65, socsoEmployerFrom60: 11.90, skbbkEmployee: 7.15, eisEachSide: 1.90 },
  { maxWage: 1100, socsoEmployee: 5.25, socsoEmployer: 18.35, socsoEmployerFrom60: 13.10, skbbkEmployee: 7.85, eisEachSide: 2.10 },
  { maxWage: 1200, socsoEmployee: 5.75, socsoEmployer: 20.15, socsoEmployerFrom60: 14.40, skbbkEmployee: 8.65, eisEachSide: 2.30 },
  { maxWage: 1300, socsoEmployee: 6.25, socsoEmployer: 21.85, socsoEmployerFrom60: 15.60, skbbkEmployee: 9.35, eisEachSide: 2.50 },
  { maxWage: 1400, socsoEmployee: 6.75, socsoEmployer: 23.65, socsoEmployerFrom60: 16.90, skbbkEmployee: 10.15, eisEachSide: 2.70 },
  { maxWage: 1500, socsoEmployee: 7.25, socsoEmployer: 25.35, socsoEmployerFrom60: 18.10, skbbkEmployee: 10.85, eisEachSide: 2.90 },
  { maxWage: 1600, socsoEmployee: 7.75, socsoEmployer: 27.15, socsoEmployerFrom60: 19.40, skbbkEmployee: 11.65, eisEachSide: 3.10 },
  { maxWage: 1700, socsoEmployee: 8.25, socsoEmployer: 28.85, socsoEmployerFrom60: 20.60, skbbkEmployee: 12.35, eisEachSide: 3.30 },
  { maxWage: 1800, socsoEmployee: 8.75, socsoEmployer: 30.65, socsoEmployerFrom60: 21.90, skbbkEmployee: 13.15, eisEachSide: 3.50 },
  { maxWage: 1900, socsoEmployee: 9.25, socsoEmployer: 32.35, socsoEmployerFrom60: 23.10, skbbkEmployee: 13.85, eisEachSide: 3.70 },
  { maxWage: 2000, socsoEmployee: 9.75, socsoEmployer: 34.15, socsoEmployerFrom60: 24.40, skbbkEmployee: 14.65, eisEachSide: 3.90 },
  { maxWage: 2100, socsoEmployee: 10.25, socsoEmployer: 35.85, socsoEmployerFrom60: 25.60, skbbkEmployee: 15.35, eisEachSide: 4.10 },
  { maxWage: 2200, socsoEmployee: 10.75, socsoEmployer: 37.65, socsoEmployerFrom60: 26.90, skbbkEmployee: 16.15, eisEachSide: 4.30 },
  { maxWage: 2300, socsoEmployee: 11.25, socsoEmployer: 39.35, socsoEmployerFrom60: 28.10, skbbkEmployee: 16.85, eisEachSide: 4.50 },
  { maxWage: 2400, socsoEmployee: 11.75, socsoEmployer: 41.15, socsoEmployerFrom60: 29.40, skbbkEmployee: 17.65, eisEachSide: 4.70 },
  { maxWage: 2500, socsoEmployee: 12.25, socsoEmployer: 42.85, socsoEmployerFrom60: 30.60, skbbkEmployee: 18.35, eisEachSide: 4.90 },
  { maxWage: 2600, socsoEmployee: 12.75, socsoEmployer: 44.65, socsoEmployerFrom60: 31.90, skbbkEmployee: 19.15, eisEachSide: 5.10 },
  { maxWage: 2700, socsoEmployee: 13.25, socsoEmployer: 46.35, socsoEmployerFrom60: 33.10, skbbkEmployee: 19.85, eisEachSide: 5.30 },
  { maxWage: 2800, socsoEmployee: 13.75, socsoEmployer: 48.15, socsoEmployerFrom60: 34.40, skbbkEmployee: 20.65, eisEachSide: 5.50 },
  { maxWage: 2900, socsoEmployee: 14.25, socsoEmployer: 49.85, socsoEmployerFrom60: 35.60, skbbkEmployee: 21.35, eisEachSide: 5.70 },
  { maxWage: 3000, socsoEmployee: 14.75, socsoEmployer: 51.65, socsoEmployerFrom60: 36.90, skbbkEmployee: 22.15, eisEachSide: 5.90 },
  { maxWage: 3100, socsoEmployee: 15.25, socsoEmployer: 53.35, socsoEmployerFrom60: 38.10, skbbkEmployee: 22.85, eisEachSide: 6.10 },
  { maxWage: 3200, socsoEmployee: 15.75, socsoEmployer: 55.15, socsoEmployerFrom60: 39.40, skbbkEmployee: 23.65, eisEachSide: 6.30 },
  { maxWage: 3300, socsoEmployee: 16.25, socsoEmployer: 56.85, socsoEmployerFrom60: 40.60, skbbkEmployee: 24.35, eisEachSide: 6.50 },
  { maxWage: 3400, socsoEmployee: 16.75, socsoEmployer: 58.65, socsoEmployerFrom60: 41.90, skbbkEmployee: 25.15, eisEachSide: 6.70 },
  { maxWage: 3500, socsoEmployee: 17.25, socsoEmployer: 60.35, socsoEmployerFrom60: 43.10, skbbkEmployee: 25.85, eisEachSide: 6.90 },
  { maxWage: 3600, socsoEmployee: 17.75, socsoEmployer: 62.15, socsoEmployerFrom60: 44.40, skbbkEmployee: 26.65, eisEachSide: 7.10 },
  { maxWage: 3700, socsoEmployee: 18.25, socsoEmployer: 63.85, socsoEmployerFrom60: 45.60, skbbkEmployee: 27.35, eisEachSide: 7.30 },
  { maxWage: 3800, socsoEmployee: 18.75, socsoEmployer: 65.65, socsoEmployerFrom60: 46.90, skbbkEmployee: 28.15, eisEachSide: 7.50 },
  { maxWage: 3900, socsoEmployee: 19.25, socsoEmployer: 67.35, socsoEmployerFrom60: 48.10, skbbkEmployee: 28.85, eisEachSide: 7.70 },
  { maxWage: 4000, socsoEmployee: 19.75, socsoEmployer: 69.15, socsoEmployerFrom60: 49.40, skbbkEmployee: 29.65, eisEachSide: 7.90 },
  { maxWage: 4100, socsoEmployee: 20.25, socsoEmployer: 70.85, socsoEmployerFrom60: 50.60, skbbkEmployee: 30.35, eisEachSide: 8.10 },
  { maxWage: 4200, socsoEmployee: 20.75, socsoEmployer: 72.65, socsoEmployerFrom60: 51.90, skbbkEmployee: 31.15, eisEachSide: 8.30 },
  { maxWage: 4300, socsoEmployee: 21.25, socsoEmployer: 74.35, socsoEmployerFrom60: 53.10, skbbkEmployee: 31.85, eisEachSide: 8.50 },
  { maxWage: 4400, socsoEmployee: 21.75, socsoEmployer: 76.15, socsoEmployerFrom60: 54.40, skbbkEmployee: 32.65, eisEachSide: 8.70 },
  { maxWage: 4500, socsoEmployee: 22.25, socsoEmployer: 77.85, socsoEmployerFrom60: 55.60, skbbkEmployee: 33.35, eisEachSide: 8.90 },
  { maxWage: 4600, socsoEmployee: 22.75, socsoEmployer: 79.65, socsoEmployerFrom60: 56.90, skbbkEmployee: 34.15, eisEachSide: 9.10 },
  { maxWage: 4700, socsoEmployee: 23.25, socsoEmployer: 81.35, socsoEmployerFrom60: 58.10, skbbkEmployee: 34.85, eisEachSide: 9.30 },
  { maxWage: 4800, socsoEmployee: 23.75, socsoEmployer: 83.15, socsoEmployerFrom60: 59.40, skbbkEmployee: 35.65, eisEachSide: 9.50 },
  { maxWage: 4900, socsoEmployee: 24.25, socsoEmployer: 84.85, socsoEmployerFrom60: 60.60, skbbkEmployee: 36.35, eisEachSide: 9.70 },
  { maxWage: 5000, socsoEmployee: 24.75, socsoEmployer: 86.65, socsoEmployerFrom60: 61.90, skbbkEmployee: 37.15, eisEachSide: 9.90 },
  { maxWage: 5100, socsoEmployee: 25.25, socsoEmployer: 88.35, socsoEmployerFrom60: 63.10, skbbkEmployee: 37.85, eisEachSide: 10.10 },
  { maxWage: 5200, socsoEmployee: 25.75, socsoEmployer: 90.15, socsoEmployerFrom60: 64.40, skbbkEmployee: 38.65, eisEachSide: 10.30 },
  { maxWage: 5300, socsoEmployee: 26.25, socsoEmployer: 91.85, socsoEmployerFrom60: 65.60, skbbkEmployee: 39.35, eisEachSide: 10.50 },
  { maxWage: 5400, socsoEmployee: 26.75, socsoEmployer: 93.65, socsoEmployerFrom60: 66.90, skbbkEmployee: 40.15, eisEachSide: 10.70 },
  { maxWage: 5500, socsoEmployee: 27.25, socsoEmployer: 95.35, socsoEmployerFrom60: 68.10, skbbkEmployee: 40.85, eisEachSide: 10.90 },
  { maxWage: 5600, socsoEmployee: 27.75, socsoEmployer: 97.15, socsoEmployerFrom60: 69.40, skbbkEmployee: 41.65, eisEachSide: 11.10 },
  { maxWage: 5700, socsoEmployee: 28.25, socsoEmployer: 98.85, socsoEmployerFrom60: 70.60, skbbkEmployee: 42.35, eisEachSide: 11.30 },
  { maxWage: 5800, socsoEmployee: 28.75, socsoEmployer: 100.65, socsoEmployerFrom60: 71.90, skbbkEmployee: 43.15, eisEachSide: 11.50 },
  { maxWage: 5900, socsoEmployee: 29.25, socsoEmployer: 102.35, socsoEmployerFrom60: 73.10, skbbkEmployee: 43.85, eisEachSide: 11.70 },
  { maxWage: 6000, socsoEmployee: 29.75, socsoEmployer: 104.15, socsoEmployerFrom60: 74.40, skbbkEmployee: 44.65, eisEachSide: 11.90 },
];

// Generate demo payroll
export function generateDemoPayroll(): { run: PayrollRun; payslips: Payslip[] } {
  const run: PayrollRun = {
    id: "pr-001",
    companyId: "comp-001",
    month: 3,
    year: 2026,
    status: "DRAFT",
    createdAt: "2026-03-01",
  };

  const payslips: Payslip[] = demoEmployees.map((emp, i) => {
    const result = calculatePayroll(
      { employee: emp, period: { month: run.month, year: run.year } },
      defaultStatutoryConfig,
      perkesoTable
    );
    return {
      id: `ps-00${i + 1}`,
      payrollRunId: run.id,
      employeeId: emp.id,
      employee: emp,
      earnings: result.earnings,
      deductions: result.deductions,
      employerContributions: result.employerContributions,
      grossPay: result.grossPay,
      totalDeductions: result.totalDeductions,
      netPay: result.netPay,
      createdAt: run.createdAt,
    };
  });

  return { run, payslips };
}
