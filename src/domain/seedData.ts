import type { Company, User, Employee, StatutoryConfig, SocsoWageBand, PayrollRun, Payslip } from "./types";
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
  eisEmployeeRate: 0.002,
  eisEmployerRate: 0.002,
  eisWageCap: 6000, // Raised from RM5,000 to RM6,000 effective 1 Oct 2024 (PERKESO). See issue #11.
  pcbEnabled: true,
};

// Official PERKESO Act 4 (Act 800) "Jadual Caruman" — CATEGORY 1 (First Category:
// employee under 60, both Employment Injury + Invalidity schemes), effective
// 1 October 2024 with the RM6,000 wage ceiling.
//
// Source: PERKESO contribution schedule as reproduced by quickhr.my/resources/blog/
// socso-contribution-table (retrieved 2026-07-25). Cross-checked against a second
// source at three checkpoints, all matching the official 0.5%(employee)/1.75%(employer)
// construction on the band reference wage:
//   • RM2,900.01–3,000  → employee 14.75, employer 51.65
//   • RM3,900.01–4,000  → employee 19.75, employer 69.15
//   • RM5,900.01–6,000  → employee 29.75, employer 104.15  (the ceiling)
// Wages above RM6,000 are capped at the top band (handled in calculateSocso).
// ⚠️ VERIFY these figures against the official PERKESO schedule before relying on them
// for statutory filing.
export const socsoTable: SocsoWageBand[] = [
  { minWage: 0, maxWage: 30, employeeContribution: 0.10, employerContribution: 0.40 },
  { minWage: 30.01, maxWage: 50, employeeContribution: 0.20, employerContribution: 0.70 },
  { minWage: 50.01, maxWage: 70, employeeContribution: 0.30, employerContribution: 1.10 },
  { minWage: 70.01, maxWage: 100, employeeContribution: 0.40, employerContribution: 1.50 },
  { minWage: 100.01, maxWage: 140, employeeContribution: 0.60, employerContribution: 2.10 },
  { minWage: 140.01, maxWage: 200, employeeContribution: 0.85, employerContribution: 2.95 },
  { minWage: 200.01, maxWage: 300, employeeContribution: 1.25, employerContribution: 4.35 },
  { minWage: 300.01, maxWage: 400, employeeContribution: 1.75, employerContribution: 6.15 },
  { minWage: 400.01, maxWage: 500, employeeContribution: 2.25, employerContribution: 7.85 },
  { minWage: 500.01, maxWage: 600, employeeContribution: 2.75, employerContribution: 9.65 },
  { minWage: 600.01, maxWage: 700, employeeContribution: 3.25, employerContribution: 11.35 },
  { minWage: 700.01, maxWage: 800, employeeContribution: 3.75, employerContribution: 13.15 },
  { minWage: 800.01, maxWage: 900, employeeContribution: 4.25, employerContribution: 14.85 },
  { minWage: 900.01, maxWage: 1000, employeeContribution: 4.75, employerContribution: 16.65 },
  { minWage: 1000.01, maxWage: 1100, employeeContribution: 5.25, employerContribution: 18.35 },
  { minWage: 1100.01, maxWage: 1200, employeeContribution: 5.75, employerContribution: 20.15 },
  { minWage: 1200.01, maxWage: 1300, employeeContribution: 6.25, employerContribution: 21.85 },
  { minWage: 1300.01, maxWage: 1400, employeeContribution: 6.75, employerContribution: 23.65 },
  { minWage: 1400.01, maxWage: 1500, employeeContribution: 7.25, employerContribution: 25.35 },
  { minWage: 1500.01, maxWage: 1600, employeeContribution: 7.75, employerContribution: 27.15 },
  { minWage: 1600.01, maxWage: 1700, employeeContribution: 8.25, employerContribution: 28.85 },
  { minWage: 1700.01, maxWage: 1800, employeeContribution: 8.75, employerContribution: 30.65 },
  { minWage: 1800.01, maxWage: 1900, employeeContribution: 9.25, employerContribution: 32.35 },
  { minWage: 1900.01, maxWage: 2000, employeeContribution: 9.75, employerContribution: 34.15 },
  { minWage: 2000.01, maxWage: 2100, employeeContribution: 10.25, employerContribution: 35.85 },
  { minWage: 2100.01, maxWage: 2200, employeeContribution: 10.75, employerContribution: 37.65 },
  { minWage: 2200.01, maxWage: 2300, employeeContribution: 11.25, employerContribution: 39.35 },
  { minWage: 2300.01, maxWage: 2400, employeeContribution: 11.75, employerContribution: 41.15 },
  { minWage: 2400.01, maxWage: 2500, employeeContribution: 12.25, employerContribution: 42.85 },
  { minWage: 2500.01, maxWage: 2600, employeeContribution: 12.75, employerContribution: 44.65 },
  { minWage: 2600.01, maxWage: 2700, employeeContribution: 13.25, employerContribution: 46.35 },
  { minWage: 2700.01, maxWage: 2800, employeeContribution: 13.75, employerContribution: 48.15 },
  { minWage: 2800.01, maxWage: 2900, employeeContribution: 14.25, employerContribution: 49.85 },
  { minWage: 2900.01, maxWage: 3000, employeeContribution: 14.75, employerContribution: 51.65 },
  { minWage: 3000.01, maxWage: 3100, employeeContribution: 15.25, employerContribution: 53.35 },
  { minWage: 3100.01, maxWage: 3200, employeeContribution: 15.75, employerContribution: 55.15 },
  { minWage: 3200.01, maxWage: 3300, employeeContribution: 16.25, employerContribution: 56.85 },
  { minWage: 3300.01, maxWage: 3400, employeeContribution: 16.75, employerContribution: 58.65 },
  { minWage: 3400.01, maxWage: 3500, employeeContribution: 17.25, employerContribution: 60.35 },
  { minWage: 3500.01, maxWage: 3600, employeeContribution: 17.75, employerContribution: 62.15 },
  { minWage: 3600.01, maxWage: 3700, employeeContribution: 18.25, employerContribution: 63.85 },
  { minWage: 3700.01, maxWage: 3800, employeeContribution: 18.75, employerContribution: 65.65 },
  { minWage: 3800.01, maxWage: 3900, employeeContribution: 19.25, employerContribution: 67.35 },
  { minWage: 3900.01, maxWage: 4000, employeeContribution: 19.75, employerContribution: 69.15 },
  { minWage: 4000.01, maxWage: 4100, employeeContribution: 20.25, employerContribution: 70.85 },
  { minWage: 4100.01, maxWage: 4200, employeeContribution: 20.75, employerContribution: 72.65 },
  { minWage: 4200.01, maxWage: 4300, employeeContribution: 21.25, employerContribution: 74.35 },
  { minWage: 4300.01, maxWage: 4400, employeeContribution: 21.75, employerContribution: 76.15 },
  { minWage: 4400.01, maxWage: 4500, employeeContribution: 22.25, employerContribution: 77.85 },
  { minWage: 4500.01, maxWage: 4600, employeeContribution: 22.75, employerContribution: 79.65 },
  { minWage: 4600.01, maxWage: 4700, employeeContribution: 23.25, employerContribution: 81.35 },
  { minWage: 4700.01, maxWage: 4800, employeeContribution: 23.75, employerContribution: 83.15 },
  { minWage: 4800.01, maxWage: 4900, employeeContribution: 24.25, employerContribution: 84.85 },
  { minWage: 4900.01, maxWage: 5000, employeeContribution: 24.75, employerContribution: 86.65 },
  { minWage: 5000.01, maxWage: 5100, employeeContribution: 25.25, employerContribution: 88.35 },
  { minWage: 5100.01, maxWage: 5200, employeeContribution: 25.75, employerContribution: 90.15 },
  { minWage: 5200.01, maxWage: 5300, employeeContribution: 26.25, employerContribution: 91.85 },
  { minWage: 5300.01, maxWage: 5400, employeeContribution: 26.75, employerContribution: 93.65 },
  { minWage: 5400.01, maxWage: 5500, employeeContribution: 27.25, employerContribution: 95.35 },
  { minWage: 5500.01, maxWage: 5600, employeeContribution: 27.75, employerContribution: 97.15 },
  { minWage: 5600.01, maxWage: 5700, employeeContribution: 28.25, employerContribution: 98.85 },
  { minWage: 5700.01, maxWage: 5800, employeeContribution: 28.75, employerContribution: 100.65 },
  { minWage: 5800.01, maxWage: 5900, employeeContribution: 29.25, employerContribution: 102.35 },
  { minWage: 5900.01, maxWage: 6000, employeeContribution: 29.75, employerContribution: 104.15 },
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
      { employee: emp },
      defaultStatutoryConfig,
      socsoTable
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
