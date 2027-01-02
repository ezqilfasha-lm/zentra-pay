import { AppLayout } from "@/components/AppLayout";
import { StatCard } from "@/components/StatCard";
import { usePayrollStore } from "@/stores/payrollStore";
import { useAuth } from "@/contexts/AuthContext";
import { payTrendLabel } from "@/domain/payTrend";
import { payslipEmailEnabled } from "@/lib/features";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import { format } from "date-fns";

const Dashboard = () => {
  const { employees, payrollRuns, payslips, fetchAll, initialized, loading } = usePayrollStore();
  const { user, activeCompanyId, role, isSuperAdmin, modulePermissions } = useAuth();
  const [profileName, setProfileName] = useState<string>("");
  const [companyDisplayName, setCompanyDisplayName] = useState<string>("");
  const [todayAttendance, setTodayAttendance] = useState(0);
  const [pendingLeaves, setPendingLeaves] = useState(0);
  const [announcements, setAnnouncements] = useState<{ id: string; title: string; message: string; created_at: string }[]>([]);

  const isAdmin = isSuperAdmin || role === "admin";

  // Determine which modules the user can see
  const canSee = (mod: keyof typeof modulePermissions) => {
    if (isAdmin) return true;
    return modulePermissions[mod];
  };

  useEffect(() => {
    fetchAll(activeCompanyId);
  }, [activeCompanyId, fetchAll]);

  useEffect(() => {
    let cancelled = false;
    if (!activeCompanyId) { setCompanyDisplayName(""); return; }
    supabase.from("companies").select("name").eq("id", activeCompanyId).single()
      .then(({ data }) => { if (!cancelled) setCompanyDisplayName(data?.name || ""); });
    return () => { cancelled = true; };
  }, [activeCompanyId]);

  useEffect(() => {
    if (user) {
      supabase.from("profiles").select("name").eq("id", user.id).single()
        .then(({ data }) => { setProfileName(data?.name || user.email?.split("@")[0] || "User"); });
    }
  }, [user]);

  useEffect(() => {
    if (!activeCompanyId) return;
    const today = format(new Date(), "yyyy-MM-dd");

    const attPromise = canSee("attendance")
      ? supabase.from("attendance_logs").select("id", { count: "exact" }).eq("company_id", activeCompanyId).gte("clock_in", `${today}T00:00:00`).then(r => r)
      : Promise.resolve({ count: 0, data: null });

    const leavePromise = canSee("leave")
      ? supabase.from("leave_requests").select("id", { count: "exact" }).eq("company_id", activeCompanyId).eq("status", "pending").then(r => r)
      : Promise.resolve({ count: 0, data: null });

    const annPromise = canSee("announcements")
      ? supabase.from("announcements").select("id, title, message, created_at").eq("company_id", activeCompanyId).order("created_at", { ascending: false }).limit(3).then(r => r)
      : Promise.resolve({ data: [] as any[] });

    Promise.all([attPromise, leavePromise, annPromise]).then(([attRes, leaveRes, annRes]) => {
      setTodayAttendance(attRes.count || 0);
      setPendingLeaves(leaveRes.count || 0);
      const now = new Date();
      setAnnouncements((annRes.data || []).filter((a: any) => !a.expires_at || new Date(a.expires_at) > now));
    });
  }, [activeCompanyId, role, modulePermissions]);

  const activeEmployees = employees.filter((e) => e.status === "ACTIVE");

  // Issue #21: the dashboard reflects LAST CALENDAR MONTH's payroll, not whatever run
  // happened to be created most recently.
  const prevMonthDate = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1);
  const lastMonth = prevMonthDate.getMonth() + 1; // 1-12
  const lastMonthYear = prevMonthDate.getFullYear();
  const latestRun = payrollRuns.find((r) => r.month === lastMonth && r.year === lastMonthYear);
  const latestPayslips = payslips.filter((p) => p.payrollRunId === latestRun?.id);

  const totalGross = latestPayslips.reduce((s, p) => s + p.grossPay, 0);
  const totalNet = latestPayslips.reduce((s, p) => s + p.netPay, 0);
  const totalDeductions = latestPayslips.reduce((s, p) => s + p.totalDeductions, 0);
  const totalEmployerCost = latestPayslips.reduce(
    (s, p) => s + p.employerContributions.epfEmployer + p.employerContributions.socsoEmployer + p.employerContributions.eisEmployer,
    0
  );

  const fmt = (n: number) => `RM ${n.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const amount = (n: number) => n.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const monthNames = ["", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const periodLabel = `${monthNames[lastMonth]} ${lastMonthYear}`;

  const monthBefore = new Date(lastMonthYear, lastMonth - 2, 1);
  const runBefore = payrollRuns.find((r) => r.month === monthBefore.getMonth() + 1 && r.year === monthBefore.getFullYear());
  const grossBefore = payslips.filter((p) => p.payrollRunId === runBefore?.id).reduce((s, p) => s + p.grossPay, 0);
  const grossTrend = payTrendLabel(totalGross, grossBefore, monthNames[monthBefore.getMonth() + 1]);

  const sum = (pick: (p: (typeof latestPayslips)[number]) => number) => latestPayslips.reduce((s, p) => s + pick(p), 0);
  const remittance = [
    { scheme: "EPF", employee: sum((p) => p.deductions.epfEmployee), employer: sum((p) => p.employerContributions.epfEmployer) },
    { scheme: "SOCSO", employee: sum((p) => p.deductions.socsoEmployee), employer: sum((p) => p.employerContributions.socsoEmployer) },
    { scheme: "EIS", employee: sum((p) => p.deductions.eisEmployee), employer: sum((p) => p.employerContributions.eisEmployer) },
    { scheme: "Lindung 24 Jam", employee: sum((p) => p.deductions.skbbkEmployee ?? 0), employer: 0 },
    { scheme: "PCB (estimate)", employee: sum((p) => p.deductions.pcb), employer: 0 },
  ];
  const remittanceEmployee = remittance.reduce((s, r) => s + r.employee, 0);
  const remittanceEmployer = remittance.reduce((s, r) => s + r.employer, 0);

  const isFinalized = latestRun?.status === "FINALIZED";
  const payslipWording = payslipEmailEnabled()
    ? {
        step: "Send payslips",
        ready: "Ready to send",
        button: "Send payslips",
        finalized: "Locked. Payslips can be emailed.",
        draft: "Not finalized yet. Payslips cannot be sent until it is.",
      }
    : {
        step: "Share payslips",
        ready: "Ready to share",
        button: "View payslips",
        finalized: "Locked. Payslips are ready to share.",
        draft: "Not finalized yet. The figures can still change.",
      };
  type StepState = "done" | "current" | "todo";
  const cycleSteps: { label: string; note: string; state: StepState }[] = latestRun
    ? [
        { label: "Run created", note: "Done", state: "done" },
        { label: "Review", note: isFinalized ? "Done" : "You are here", state: isFinalized ? "done" : "current" },
        { label: "Finalize", note: isFinalized ? "Done" : "Next", state: isFinalized ? "done" : "todo" },
        { label: payslipWording.step, note: isFinalized ? payslipWording.ready : "After finalizing", state: isFinalized ? "current" : "todo" },
      ]
    : [
        { label: "Run payroll", note: "Start here", state: "current" },
        { label: "Review", note: "Next", state: "todo" },
        { label: "Finalize", note: "Later", state: "todo" },
        { label: payslipWording.step, note: "After finalizing", state: "todo" },
      ];
  const stepBar: Record<StepState, string> = { done: "bg-mint", current: "bg-white", todo: "bg-white/20" };
  const stepNote: Record<StepState, string> = { done: "text-mint", current: "text-white", todo: "text-[#AEB9CC]" };

  const nextAction = !latestRun
    ? { label: "Go to payroll", to: "/payroll" }
    : isFinalized
      ? { label: payslipWording.button, to: `/payslips?run=${latestRun.id}` }
      : { label: "Review and finalize", to: "/payroll" };

  if (loading && !initialized) {
    return (
      <AppLayout title="Dashboard">
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout
      eyebrow={`Welcome back, ${profileName}`}
      title={canSee("payroll") ? `${periodLabel} payroll` : companyDisplayName || "Dashboard"}
    >
      <div className="space-y-6 animate-fade-in">
        {canSee("payroll") && (
          <section className="glass-dark rounded-[28px] px-6 py-7 md:px-9 flex flex-wrap items-end justify-between gap-8">
            <div className="space-y-2">
              <p className="text-sm glass-dark-muted">
                {latestRun ? `Net payable to ${latestPayslips.length} employees` : `No payroll run for ${periodLabel} yet`}
              </p>
              <p className="text-4xl md:text-[52px] font-bold leading-none tabular-nums tracking-[-0.04em]">{fmt(totalNet)}</p>
              {latestRun && (
                <div className="flex flex-wrap items-center gap-2.5 pt-1.5">
                  <Badge variant={isFinalized ? "success" : "warning"}>{isFinalized ? "Finalized" : "Draft"}</Badge>
                  <span className="text-[13px] glass-dark-muted">
                    {isFinalized ? payslipWording.finalized : payslipWording.draft}
                  </span>
                </div>
              )}
            </div>
            <div className="flex max-w-[500px] flex-[1_1_380px] flex-col gap-4">
              <ol className="grid grid-cols-4 gap-2.5">
                {cycleSteps.map((step) => (
                  <li key={step.label} className="space-y-2">
                    <div className={`h-[5px] rounded-full ${stepBar[step.state]}`} />
                    <div>
                      <p className={`text-[13px] font-semibold ${step.state === "todo" ? "glass-dark-muted" : "text-white"}`}>{step.label}</p>
                      <p className={`text-xs ${stepNote[step.state]}`}>{step.note}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <Button asChild variant="mint" className="self-start">
                <Link to={nextAction.to}>{nextAction.label}</Link>
              </Button>
            </div>
          </section>
        )}

        {(canSee("payroll") || canSee("employees")) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {canSee("employees") && (
              <StatCard title="Active employees" value={activeEmployees.length.toString()} subtitle={`${employees.length} registered`} />
            )}
            {canSee("payroll") && (
              <>
                <StatCard title="Gross pay" value={fmt(totalGross)} subtitle={grossTrend ?? "Salary and allowances"} />
                <StatCard title="Employee deductions" value={fmt(totalDeductions)} subtitle="Withheld from pay" />
                <StatCard title="Employer contributions" value={fmt(totalEmployerCost)} subtitle="EPF + SOCSO + EIS" />
              </>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-start gap-4">
          {canSee("payslips") && canSee("payroll") && (
            <section className="glass min-w-0 flex-[2_1_520px] overflow-hidden rounded-3xl">
              <div className="px-6 pt-5 pb-2.5">
                <h2 className="text-lg font-semibold tracking-[-0.02em]">What to remit for {monthNames[lastMonth]}</h2>
                <p className="text-[13px] text-muted-foreground">Statutory amounts by scheme</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-sm">
                  <thead>
                    <tr className="table-header">
                      <th scope="col" className="py-3 px-6 text-left">Scheme</th>
                      <th scope="col" className="py-3 px-6 text-right">Employee</th>
                      <th scope="col" className="py-3 px-6 text-right">Employer</th>
                      <th scope="col" className="py-3 px-6 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {remittance.map((row) => (
                      <tr key={row.scheme} className="border-b border-foreground/10">
                        <th scope="row" className="py-3 px-6 text-left font-medium">{row.scheme}</th>
                        <td className="py-3 px-6 text-right tabular-nums">{amount(row.employee)}</td>
                        <td className={`py-3 px-6 text-right tabular-nums ${row.employer === 0 ? "text-muted-foreground" : ""}`}>{amount(row.employer)}</td>
                        <td className="py-3 px-6 text-right tabular-nums">{amount(row.employee + row.employer)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-foreground/[0.04] font-semibold">
                      <th scope="row" className="py-3 px-6 text-left">Total (RM)</th>
                      <td className="py-3 px-6 text-right tabular-nums">{amount(remittanceEmployee)}</td>
                      <td className="py-3 px-6 text-right tabular-nums">{amount(remittanceEmployer)}</td>
                      <td className="py-3 px-6 text-right tabular-nums">{amount(remittanceEmployee + remittanceEmployer)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
          )}

          {(canSee("attendance") || canSee("leave") || canSee("announcements")) && (
            <section className="glass min-w-0 flex-[1_1_280px] rounded-3xl p-6">
              <h2 className="mb-1.5 text-lg font-semibold tracking-[-0.02em]">Today</h2>
              <div className="divide-y divide-foreground/10">
                {canSee("leave") && (
                  <Link to="/leave" className="flex min-h-[60px] items-center justify-between gap-3">
                    <span>
                      <span className="block text-sm font-semibold">Leave requests</span>
                      <span className="block text-xs text-muted-foreground">Awaiting approval</span>
                    </span>
                    <span className="text-[22px] font-semibold tabular-nums">{pendingLeaves}</span>
                  </Link>
                )}
                {canSee("attendance") && (
                  <Link to="/attendance" className="flex min-h-[60px] items-center justify-between gap-3">
                    <span>
                      <span className="block text-sm font-semibold">Clocked in</span>
                      <span className="block text-xs text-muted-foreground">Of {activeEmployees.length} active employees</span>
                    </span>
                    <span className="text-[22px] font-semibold tabular-nums">{todayAttendance}</span>
                  </Link>
                )}
                {canSee("announcements") && (
                  <Link to="/announcements" className="flex min-h-[60px] flex-col justify-center gap-0.5">
                    {announcements.length === 0 ? (
                      <span className="text-sm text-muted-foreground">No announcements</span>
                    ) : (
                      <>
                        <span className="text-xs text-muted-foreground">
                          Latest announcement · {format(new Date(announcements[0].created_at), "d MMM yyyy")}
                        </span>
                        <span className="text-sm font-semibold">{announcements[0].title}</span>
                      </>
                    )}
                  </Link>
                )}
              </div>
            </section>
          )}
        </div>
      </div>
    </AppLayout>
  );
};


export default Dashboard;
