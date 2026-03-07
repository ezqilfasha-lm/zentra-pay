import { AppLayout } from "@/components/AppLayout";
import { StatCard } from "@/components/StatCard";
import { usePayrollStore } from "@/stores/payrollStore";
import { useAuth } from "@/contexts/AuthContext";
import { useEffect, useState } from "react";
import { db } from "@/integrations/supabase/client";
import { doc, getDoc, collection, getDocs, query, where } from "firebase/firestore";
import { Users, DollarSign, Building2, TrendingUp, Clock, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";

const Dashboard = () => {
  const { employees, payrollRuns, payslips, fetchAll, initialized, loading } = usePayrollStore();
  const { user, activeCompanyId } = useAuth();
  const [profileName, setProfileName] = useState<string>("");
  const [companyDisplayName, setCompanyDisplayName] = useState<string>("");

  useEffect(() => {
    fetchAll(activeCompanyId);
  }, [activeCompanyId, fetchAll]);

  // Fetch company name from companies collection, tenant-aware
  useEffect(() => {
    let cancelled = false;

    if (!activeCompanyId) {
      setCompanyDisplayName("");
      return;
    }

    const fetchCompanyName = async () => {
      try {
        const companyDoc = await getDoc(doc(db, "companies", activeCompanyId));
        if (!cancelled && companyDoc.exists()) {
          setCompanyDisplayName(companyDoc.data()?.name || "");
        }
      } catch (error) {
        console.error("Error fetching company:", error);
      }
    };

    fetchCompanyName();
    return () => { cancelled = true; };
  }, [activeCompanyId]);

  useEffect(() => {
    if (user) {
      const fetchProfileName = async () => {
        try {
          const profileDoc = await getDoc(doc(db, "profiles", user.uid));
          if (profileDoc.exists()) {
            setProfileName(profileDoc.data()?.name || user.email?.split("@")[0] || "User");
          }
        } catch (error) {
          console.error("Error fetching profile:", error);
          setProfileName(user.email?.split("@")[0] || "User");
        }
      };

      fetchProfileName();
    }
  }, [user]);

  const activeEmployees = employees.filter((e) => e.status === "ACTIVE");
  const latestRun = payrollRuns[payrollRuns.length - 1];
  const latestPayslips = payslips.filter((p) => p.payrollRunId === latestRun?.id);

  const totalGross = latestPayslips.reduce((s, p) => s + p.grossPay, 0);
  const totalNet = latestPayslips.reduce((s, p) => s + p.netPay, 0);
  const totalDeductions = latestPayslips.reduce((s, p) => s + p.totalDeductions, 0);
  const totalEmployerCost = latestPayslips.reduce(
    (s, p) => s + p.employerContributions.epfEmployer + p.employerContributions.socsoEmployer + p.employerContributions.eisEmployer,
    0
  );

  const fmt = (n: number) => `RM ${n.toLocaleString("en-MY", { minimumFractionDigits: 2 })}`;
  const monthNames = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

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
        {/* Welcome */}
        <div>
          <h2 className="text-2xl font-bold text-foreground">Welcome back, {profileName} 👋</h2>
          <p className="text-sm text-muted-foreground mt-1">Payroll overview for {monthNames[latestRun?.month || 0]} {latestRun?.year || new Date().getFullYear()}</p>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard title="Active Employees" value={activeEmployees.length.toString()} subtitle={`${employees.length} total registered`} icon={Users} />
          <StatCard title="Total Gross Pay" value={fmt(totalGross)} subtitle="This month" icon={DollarSign} trend={{ value: "2.3% vs last month", positive: true }} />
          <StatCard title="Net Payable" value={fmt(totalNet)} subtitle="After deductions" icon={TrendingUp} />
          <StatCard title="Employer Cost" value={fmt(totalEmployerCost)} subtitle="EPF + SOCSO + EIS" icon={Building2} />
        </div>

        {/* Payroll Run Summary & Recent */}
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
                      <td className="py-3 px-4 font-medium text-foreground">{ps.employee?.name}</td>
                      <td className="py-3 px-4 text-muted-foreground">{ps.employee?.position}</td>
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
      </div>
    </AppLayout>
  );
};

export default Dashboard;
