import { AppLayout } from "@/components/AppLayout";
import { StatCard } from "@/components/StatCard";
import { usePayrollStore } from "@/stores/payrollStore";
import { useAuth } from "@/contexts/AuthContext";
import { useEffect, useState } from "react";
// import { supabase } from "@/integrations/supabase/client";
import { getOne, getWhere } from "@/firebase/firestore";
import { Users, DollarSign, Building2, TrendingUp, Clock, Loader2, CalendarDays, Megaphone } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { format } from "date-fns";
import type { Payslip } from "@/domain/types";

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
    getOne<{ name: string }>("companies", activeCompanyId)
      .then(({ data }) => {
        if (!cancelled) {
          setCompanyDisplayName(data?.name || "");
        }
      });
    return () => { cancelled = true; };
  }, [activeCompanyId]);

  useEffect(() => {
    if (user) {
      getOne<{ name: string }>("profiles", user.id)
        .then(({ data }) => {
          setProfileName(data?.name || user.email?.split("@")[0] || "User");
        });
    }
  }, [user]);

  useEffect(() => {
    if (!activeCompanyId) return;
    const today = format(new Date(), "yyyy-MM-dd");

    const attPromise = canSee("attendance")
      ? getWhere<any>("attendance_logs", "company_id", "==", activeCompanyId)
      : Promise.resolve({ data: [] as any[], error: null });

    const leavePromise = canSee("leave")
      ? getWhere<any>("leave_requests", "company_id", "==", activeCompanyId)
      : Promise.resolve({ data: [] as any[], error: null });

    const annPromise = canSee("announcements")
      ? getWhere<any>("announcements", "company_id", "==", activeCompanyId)
      : Promise.resolve({ data: [] as any[], error: null });

    Promise.all([attPromise, leavePromise, annPromise]).then(([attRes, leaveRes, annRes]) => {
      const todayStart = `${today}T00:00:00`;
      const todayEnd = `${today}T23:59:59`;

      const attData = attRes.data || [];
      setTodayAttendance(
        attData.filter((a: any) => a.clock_in >= todayStart && a.clock_in <= todayEnd).length
      );

      const leaveData = leaveRes.data || [];
      setPendingLeaves(leaveData.filter((l: any) => l.status === "pending").length);

      const now = new Date();
      const annData = (annRes.data || []) as any[];
      setAnnouncements(
        annData
          .filter((a) => !a.expires_at || new Date(a.expires_at) > now)
          .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
          .slice(0, 3)
      );
    });
  }, [activeCompanyId, role, modulePermissions]);

  const activeEmployees = employees.filter((e) => e.status === "ACTIVE");
  const latestRun = payrollRuns[payrollRuns.length - 1];
  const latestPayslips = payslips.filter((p) => p.payrollRunId === latestRun?.id);

  const totalGross = latestPayslips.reduce((s, p) => s + p.grossPay, 0);
  const todaysMonth = new Date().getMonth() + 1;
  const todaysYear = new Date().getFullYear();
  const previousMonth = (todaysMonth - 1) > 0 ? todaysMonth - 1 : 12;
  const previousYear = previousMonth > 0 ? todaysYear : todaysYear - 1;
  const previousRun = payrollRuns.length > 1 ? payrollRuns.find((r) => r.month === previousMonth && r.year === previousYear) : undefined;
  const previousPayslips = previousRun ? payslips.filter((p) => p.payrollRunId === previousRun.id) : [];
  const previousTotalGross = previousPayslips.reduce((s, p) => s + p.grossPay, 0);
  const grossTrend =
    previousRun && previousTotalGross > 0
      ? {
          value: `${Math.abs(((totalGross - previousTotalGross) / previousTotalGross) * 100).toFixed(1)}% vs last month`,
          positive: totalGross >= previousTotalGross,
        }
      : undefined;
  const totalNet = latestPayslips.reduce((s, p) => s + p.netPay, 0);
  const totalDeductions = latestPayslips.reduce((s, p) => s + p.totalDeductions, 0);
  const totalEmployerCost = latestPayslips.reduce(
    (s, p) => s + p.employerContributions.epfEmployer + p.employerContributions.socsoEmployer + p.employerContributions.eisEmployer,
    0
  );

  const fmt = (n: number) => `RM ${n.toLocaleString("en-MY", { minimumFractionDigits: 2 })}`;
  const monthNames = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  const getEmployeeDisplayName = (ps: Payslip) => {
    const liveName = ps.employee?.name;
    const snapshotName = ps.employeeNameSnapshot;
    // Preserve original name when available; do not replace with labels.
    return liveName || snapshotName || "";
  };

  const getEmployeePosition = (ps: Payslip) => {
    if ((ps.employee && ps.employee.deleted) || (!ps.employee && (ps.employeeNameSnapshot || ps.employeePositionSnapshot))) {
      return "Former employee";
    }
    return ps.employee?.position || ps.employeePositionSnapshot || "";
  };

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
    <AppLayout title="Dashboard">
      <div className="space-y-8 animate-fade-in">
        <div>
          <h2 className="text-2xl font-bold text-foreground">Welcome back, {profileName} 👋</h2>
          <p className="text-sm text-muted-foreground mt-1">
            {canSee("payroll")
              ? `Payroll overview for ${monthNames[latestRun?.month || 0]} ${latestRun?.year || new Date().getFullYear()}`
              : `Dashboard overview`}
          </p>
        </div>

        {/* Stats Grid - only show payroll stats if user has access */}
        {canSee("payroll") && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {canSee("employees") && (
                <StatCard title="Active Employees" value={activeEmployees.length.toString()} subtitle={`${employees.length} total registered`} icon={Users} />
            )}
            <StatCard title="Total Gross Pay" value={fmt(totalGross)} subtitle="This month" icon={DollarSign} trend={grossTrend} />
            <StatCard title="Net Payable" value={fmt(totalNet)} subtitle="After deductions" icon={TrendingUp} />
            <StatCard title="Employer Cost" value={fmt(totalEmployerCost)} subtitle="EPF + SOCSO + EIS" icon={Building2} />
          </div>
        )}

        {/* Employee count if user can see employees but not payroll */}
        {!canSee("payroll") && canSee("employees") && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard title="Active Employees" value={activeEmployees.length.toString()} subtitle={`${employees.length} total registered`} icon={Users} />
          </div>
        )}

        {/* Payroll Run Summary - only for payroll access */}
        {canSee("payroll") && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-card border rounded-xl p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-foreground">Payroll Summary</h3>
                <Badge variant={latestRun?.status === "FINALIZED" ? "default" : "secondary"}>
                  {latestRun?.status || "N/A"}
                </Badge>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="table-header">
                      <th className="text-left py-3 px-4 rounded-l-lg">Employee</th>
                      <th className="text-left py-3 px-4">Position</th>
                      <th className="text-right py-3 px-4">Gross</th>
                      <th className="text-right py-3 px-4">Deductions</th>
                      <th className="text-right py-3 px-4 rounded-r-lg">Net Pay</th>
                    </tr>
                  </thead>
                  <tbody>
                    {latestPayslips.map((ps) => (
                      <tr key={ps.id} className="border-b border-border/50 last:border-0 hover:bg-muted/30 transition-colors">
                        <td className="py-3 px-4 font-medium text-foreground">{getEmployeeDisplayName(ps)}</td>
                        <td className="py-3 px-4 text-muted-foreground">{getEmployeePosition(ps)}</td>
                        <td className="py-3 px-4 text-right font-mono text-foreground">{fmt(ps.grossPay)}</td>
                        <td className="py-3 px-4 text-right font-mono text-destructive">{fmt(ps.totalDeductions)}</td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-foreground">{fmt(ps.netPay)}</td>
                      </tr>
                    ))}
                    {latestPayslips.length === 0 && (
                      <tr><td colSpan={5} className="py-8 text-center text-muted-foreground">No payroll data yet. Add employees and run payroll to see results here.</td></tr>
                    )}
                  </tbody>
                  {latestPayslips.length > 0 && (
                    <tfoot>
                      <tr className="bg-muted/50">
                        <td colSpan={2} className="py-3 px-4 font-semibold text-foreground rounded-l-lg">Total</td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-foreground">{fmt(totalGross)}</td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-destructive">{fmt(totalDeductions)}</td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-foreground rounded-r-lg">{fmt(totalNet)}</td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>

            <div className="space-y-4">
              {canSee("payslips") && (
                <div className="bg-card border rounded-xl p-6">
                  <h3 className="font-semibold text-foreground mb-3">Statutory Summary</h3>
                  <div className="space-y-3">
                    {[
                      { label: "EPF (Employee)", value: fmt(latestPayslips.reduce((s, p) => s + p.deductions.epfEmployee, 0)) },
                      { label: "EPF (Employer)", value: fmt(latestPayslips.reduce((s, p) => s + p.employerContributions.epfEmployer, 0)) },
                      { label: "SOCSO (Employee)", value: fmt(latestPayslips.reduce((s, p) => s + p.deductions.socsoEmployee, 0)) },
                      { label: "EIS (Employee)", value: fmt(latestPayslips.reduce((s, p) => s + p.deductions.eisEmployee, 0)) },
                      { label: "PCB / Tax", value: fmt(latestPayslips.reduce((s, p) => s + p.deductions.pcb, 0)) },
                    ].map((item) => (
                      <div key={item.label} className="flex justify-between items-center">
                        <span className="text-xs text-muted-foreground">{item.label}</span>
                        <span className="text-xs font-mono font-medium text-foreground">{item.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="bg-card border rounded-xl p-6">
                <div className="flex items-center gap-2 mb-3">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                  <h3 className="font-semibold text-foreground">Payroll Runs</h3>
                </div>
                <div className="space-y-2">
                  {payrollRuns.length === 0 && (
                    <p className="text-xs text-muted-foreground">No payroll runs yet</p>
                  )}
                  {payrollRuns.slice(-3).reverse().map((r) => (
                    <div key={r.id} className="flex justify-between items-center py-1.5">
                      <span className="text-xs text-muted-foreground">{monthNames[r.month]} {r.year}</span>
                      <Badge variant={r.status === "FINALIZED" ? "default" : "outline"} className="text-[10px]">
                        {r.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* HR Quick Widgets - conditionally rendered */}
        {(canSee("attendance") || canSee("leave") || canSee("announcements")) && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {canSee("attendance") && (
              <Card>
                <CardContent className="pt-6">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="p-2 rounded-lg bg-primary/10">
                      <Clock className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-foreground text-sm">Today's Attendance</h3>
                      <p className="text-2xl font-bold text-foreground">{todayAttendance}</p>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">Employees clocked in today</p>
                </CardContent>
              </Card>
            )}

            {canSee("leave") && (
              <Card>
                <CardContent className="pt-6">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="p-2 rounded-lg bg-warning/10">
                      <CalendarDays className="h-5 w-5 text-warning" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-foreground text-sm">Pending Leave</h3>
                      <p className="text-2xl font-bold text-foreground">{pendingLeaves}</p>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">Requests awaiting approval</p>
                </CardContent>
              </Card>
            )}

            {canSee("announcements") && (
              <Card>
                <CardContent className="pt-6">
                  <div className="flex items-center gap-2 mb-3">
                    <Megaphone className="h-4 w-4 text-muted-foreground" />
                    <h3 className="font-semibold text-foreground text-sm">Recent Announcements</h3>
                  </div>
                  {announcements.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No announcements</p>
                  ) : (
                    <div className="space-y-2">
                      {announcements.map((a) => (
                        <div key={a.id} className="border-l-2 border-primary pl-3 py-1">
                          <p className="text-xs font-medium text-foreground">{a.title}</p>
                          <p className="text-[10px] text-muted-foreground">{format(new Date(a.created_at), "dd MMM yyyy")}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </div>
    </AppLayout>
  );
};

export default Dashboard;
