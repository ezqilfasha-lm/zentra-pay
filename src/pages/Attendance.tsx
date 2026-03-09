import { AppLayout } from "@/components/AppLayout";
import { useAuth } from "@/contexts/AuthContext";
import { useEffect, useState } from "react";
// import { supabase } from "@/integrations/supabase/client";
import { getWhere, insertOne, updateOne } from "@/firebase/firestore";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Clock, LogIn, LogOut, Loader2, Users, CalendarDays } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";

interface AttendanceLog {
  id: string;
  company_id: string;
  employee_id: string;
  clock_in: string;
  clock_out: string | null;
  total_hours: number;
  method: string;
  created_at: string;
  employee_name?: string;
}

const Attendance = () => {
  const { user, activeCompanyId, role, isSuperAdmin } = useAuth();
  const { toast } = useToast();
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [employees, setEmployees] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [clocking, setClocking] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<string>("");
  const [filterDate, setFilterDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [filterEmployee, setFilterEmployee] = useState<string>("all");

  const isAdmin = isSuperAdmin || role === "admin";

  const fetchData = async () => {
    if (!activeCompanyId) return;
    setLoading(true);

    const [empRes, logRes] = await Promise.all([
      getWhere<any>("employees", "company_id", "==", activeCompanyId),
      getWhere<any>(
        "attendance_logs",
        "company_id",
        "==",
        activeCompanyId,
        { field: "clock_in", asc: false }
      ),
    ]);

    const emps = (empRes.data || []).filter((e) => e.status === "ACTIVE");
    setEmployees(emps);

    const empMap = new Map(emps.map((e: any) => [e.id, e.name]));
    const enriched = (logRes.data || []).map((l: any) => ({
      ...l,
      employee_name: empMap.get(l.employee_id) || "Unknown",
    }));
    setLogs(enriched);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, [activeCompanyId]);

  const handleClockIn = async () => {
    if (!user || !activeCompanyId || !selectedEmployee) return;
    setClocking(true);

    // Check if already clocked in today without clock out
    const today = format(new Date(), "yyyy-MM-dd");
    const { data: existingAll } = await getWhere<any>(
      "attendance_logs",
      "employee_id",
      "==",
      selectedEmployee
    );
    const todayStart = `${today}T00:00:00`;
    const todayEnd = `${today}T23:59:59`;
    const existing = (existingAll || []).filter(
      (l) =>
        l.company_id === activeCompanyId &&
        l.clock_in >= todayStart &&
        l.clock_in <= todayEnd &&
        !l.clock_out
    );

    if (existing.length > 0) {
      toast({ title: "Already clocked in", description: "This employee has an open clock-in for today.", variant: "destructive" });
      setClocking(false);
      return;
    }

    const { error } = await insertOne("attendance_logs", {
      company_id: activeCompanyId,
      employee_id: selectedEmployee,
      user_id: user.id,
      clock_in: new Date().toISOString(),
      method: "manual",
    } as any);

    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Clocked In", description: "Attendance recorded successfully." });
      fetchData();
    }
    setClocking(false);
  };

  const handleClockOut = async (logId: string, clockInTime: string) => {
    const now = new Date();
    const clockIn = new Date(clockInTime);
    const totalHours = Math.round(((now.getTime() - clockIn.getTime()) / 3600000) * 100) / 100;

    const { error } = await updateOne("attendance_logs", logId, {
      clock_out: now.toISOString(),
      total_hours: totalHours,
    });

    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Clocked Out", description: `Total hours: ${totalHours}h` });
      fetchData();
    }
  };

  const filteredLogs = logs.filter((l) => {
    const logDate = format(new Date(l.clock_in), "yyyy-MM-dd");
    const dateMatch = logDate === filterDate;
    const empMatch = filterEmployee === "all" || l.employee_id === filterEmployee;
    return dateMatch && empMatch;
  });

  const todayStr = format(new Date(), "yyyy-MM-dd");
  const todayLogs = logs.filter((l) => format(new Date(l.clock_in), "yyyy-MM-dd") === todayStr);
  const presentToday = new Set(todayLogs.map((l) => l.employee_id)).size;
  const openClockIns = todayLogs.filter((l) => !l.clock_out).length;

  if (loading) {
    return (
      <AppLayout title="Attendance">
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout title="Attendance">
      <div className="space-y-6 animate-fade-in">
        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-primary/10">
                  <Users className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-foreground">{presentToday}</p>
                  <p className="text-xs text-muted-foreground">Present Today</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-accent/10">
                  <Clock className="h-5 w-5 text-accent" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-foreground">{openClockIns}</p>
                  <p className="text-xs text-muted-foreground">Still Working</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-secondary">
                  <CalendarDays className="h-5 w-5 text-secondary-foreground" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-foreground">{employees.length}</p>
                  <p className="text-xs text-muted-foreground">Active Employees</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Clock In/Out */}
        {isAdmin && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Record Attendance</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col sm:flex-row gap-3">
                <Select value={selectedEmployee} onValueChange={setSelectedEmployee}>
                  <SelectTrigger className="sm:w-64">
                    <SelectValue placeholder="Select employee" />
                  </SelectTrigger>
                  <SelectContent>
                    {employees.map((e) => (
                      <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button onClick={handleClockIn} disabled={!selectedEmployee || clocking} className="gap-2">
                  <LogIn className="h-4 w-4" /> Clock In
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Filters & Log Table */}
        <Card>
          <CardHeader>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <CardTitle className="text-base">Attendance Log</CardTitle>
              <div className="flex gap-2">
                <Input type="date" value={filterDate} onChange={(e) => setFilterDate(e.target.value)} className="w-40" />
                <Select value={filterEmployee} onValueChange={setFilterEmployee}>
                  <SelectTrigger className="w-44">
                    <SelectValue placeholder="All employees" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Employees</SelectItem>
                    {employees.map((e) => (
                      <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="table-header">
                    <th className="text-left py-3 px-4 rounded-l-lg">Employee</th>
                    <th className="text-left py-3 px-4">Clock In</th>
                    <th className="text-left py-3 px-4">Clock Out</th>
                    <th className="text-right py-3 px-4">Hours</th>
                    <th className="text-center py-3 px-4">Method</th>
                    <th className="text-center py-3 px-4 rounded-r-lg">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLogs.map((log) => (
                    <tr key={log.id} className="border-b border-border/50 last:border-0 hover:bg-muted/30 transition-colors">
                      <td className="py-3 px-4 font-medium text-foreground">{log.employee_name}</td>
                      <td className="py-3 px-4 text-muted-foreground">{format(new Date(log.clock_in), "hh:mm a")}</td>
                      <td className="py-3 px-4 text-muted-foreground">
                        {log.clock_out ? format(new Date(log.clock_out), "hh:mm a") : <Badge variant="outline" className="text-[10px]">Active</Badge>}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-foreground">
                        {log.clock_out ? `${log.total_hours}h` : "—"}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <Badge variant="secondary" className="text-[10px] capitalize">{log.method}</Badge>
                      </td>
                      <td className="py-3 px-4 text-center">
                        {!log.clock_out && isAdmin && (
                          <Button size="sm" variant="outline" className="gap-1 h-7 text-xs" onClick={() => handleClockOut(log.id, log.clock_in)}>
                            <LogOut className="h-3 w-3" /> Clock Out
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {filteredLogs.length === 0 && (
                    <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">No attendance records for this date.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
};

export default Attendance;
