import { AppLayout } from "@/components/AppLayout";
import { useAuth } from "@/contexts/AuthContext";
import { useEffect, useState } from "react";
// import { supabase } from "@/integrations/supabase/client";
import { getWhere, insertOne, updateOne } from "@/firebase/firestore";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { CalendarDays, Plus, Check, X, Loader2, Clock } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";

interface LeaveRequest {
  id: string;
  company_id: string;
  employee_id: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  reason: string;
  status: string;
  approved_by: string | null;
  created_at: string;
  employee_name?: string;
}

const LEAVE_TYPES = [
  { value: "annual", label: "Annual Leave" },
  { value: "medical", label: "Medical Leave" },
  { value: "emergency", label: "Emergency Leave" },
  { value: "unpaid", label: "Unpaid Leave" },
  { value: "maternity", label: "Maternity Leave" },
  { value: "paternity", label: "Paternity Leave" },
  { value: "replacement", label: "Replacement Leave" },
];

const Leave = () => {
  const { user, activeCompanyId, role, isSuperAdmin } = useAuth();
  const { toast } = useToast();
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [employees, setEmployees] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // The employee record linked to the current user (for normal users)
  const [myEmployeeId, setMyEmployeeId] = useState<string | null>(null);
  const [myEmployeeName, setMyEmployeeName] = useState<string>("");

  // Form state
  const [formEmployee, setFormEmployee] = useState("");
  const [formType, setFormType] = useState("annual");
  const [formStart, setFormStart] = useState("");
  const [formEnd, setFormEnd] = useState("");
  const [formReason, setFormReason] = useState("");

  const [filterStatus, setFilterStatus] = useState<string>("all");

  const isAdmin = isSuperAdmin || role === "admin";

  const fetchData = async () => {
    if (!activeCompanyId) return;
    setLoading(true);

    // Fetch employees first to find the current user's employee record
    const { data: empData } = await getWhere<any>("employees", "company_id", "==", activeCompanyId);
    const emps = (empData || []).filter((e) => e.status === "ACTIVE");
    setEmployees(emps.map((e: any) => ({ id: e.id, name: e.name })));

    // Find the employee record linked to the current user (match by user_id first, then by email)
    let foundEmployeeId: string | null = null;
    if (!isAdmin && user) {
      let myEmp = emps.find((e: any) => e.user_id === user.id);
      if (!myEmp && user.email) {
        myEmp = emps.find((e: any) => e.email && e.email.toLowerCase() === user.email!.toLowerCase());
      }
      if (myEmp) {
        foundEmployeeId = myEmp.id;
        setMyEmployeeId(myEmp.id);
        setMyEmployeeName((myEmp as any).name);
        setFormEmployee(myEmp.id);
      }
    }

    // Fetch leave requests — admins see all, normal users see only their own employee's requests
    const { data: leaveDataRaw } = await getWhere<any>(
      "leave_requests",
      "company_id",
      "==",
      activeCompanyId,
      { field: "created_at", asc: false }
    );
    let leaves = leaveDataRaw || [];
    if (!isAdmin && foundEmployeeId) {
      leaves = leaves.filter((r: any) => r.employee_id === foundEmployeeId);
    } else if (!isAdmin && user) {
      leaves = leaves.filter((r: any) => r.user_id === user.id);
    }

    const empMap = new Map(emps.map((e: any) => [e.id, e.name]));
    setRequests(
      leaves.map((r: any) => ({
        ...r,
        employee_name: empMap.get(r.employee_id) || "Unknown",
      }))
    );
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, [activeCompanyId]);

  const handleSubmit = async () => {
    const employeeId = isAdmin ? formEmployee : myEmployeeId;
    if (!user || !activeCompanyId || !employeeId || !formStart || !formEnd) return;
    setSubmitting(true);

    const { error } = await insertOne("leave_requests", {
      company_id: activeCompanyId,
      employee_id: employeeId,
      user_id: user.id,
      leave_type: formType,
      start_date: formStart,
      end_date: formEnd,
      reason: formReason,
      status: "pending",
    } as any);

    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Leave Submitted", description: "Leave request created successfully." });
      setDialogOpen(false);
      if (isAdmin) setFormEmployee("");
      setFormType("annual"); setFormStart(""); setFormEnd(""); setFormReason("");
      fetchData();
    }
    setSubmitting(false);
  };

  const handleApprove = async (id: string) => {
    if (!user) return;
    const { error } = await updateOne("leave_requests", id, { status: "approved", approved_by: user.id });
    if (!error) { toast({ title: "Leave Approved" }); fetchData(); }
  };

  const handleReject = async (id: string) => {
    if (!user) return;
    const { error } = await updateOne("leave_requests", id, { status: "rejected", approved_by: user.id });
    if (!error) { toast({ title: "Leave Rejected" }); fetchData(); }
  };

  const filtered = requests.filter((r) => filterStatus === "all" || r.status === filterStatus);

  const pendingCount = requests.filter((r) => r.status === "pending").length;
  const approvedCount = requests.filter((r) => r.status === "approved").length;

  const statusColor = (s: string) => {
    if (s === "approved") return "default";
    if (s === "rejected") return "destructive";
    return "secondary";
  };

  // Normal users can apply leave if they have a linked employee record
  const canApplyLeave = isAdmin || !!myEmployeeId;

  if (loading) {
    return (
      <AppLayout title="Leave Management">
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout title="Leave Management">
      <div className="space-y-6 animate-fade-in">
        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-warning/10">
                  <Clock className="h-5 w-5 text-warning" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-foreground">{pendingCount}</p>
                  <p className="text-xs text-muted-foreground">Pending Requests</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-primary/10">
                  <Check className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-foreground">{approvedCount}</p>
                  <p className="text-xs text-muted-foreground">Approved This Period</p>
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
                  <p className="text-2xl font-bold text-foreground">{requests.length}</p>
                  <p className="text-xs text-muted-foreground">Total Requests</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Actions */}
        <div className="flex justify-between items-center">
          <Select value={filterStatus} onValueChange={setFilterStatus}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="approved">Approved</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
            </SelectContent>
          </Select>

          {canApplyLeave && (
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button className="gap-2"><Plus className="h-4 w-4" /> {isAdmin ? "New Request" : "Apply Leave"}</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{isAdmin ? "Submit Leave Request" : "Apply for Leave"}</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 mt-2">
                  {isAdmin ? (
                    <div>
                      <Label>Employee</Label>
                      <Select value={formEmployee} onValueChange={setFormEmployee}>
                        <SelectTrigger><SelectValue placeholder="Select employee" /></SelectTrigger>
                        <SelectContent>
                          {employees.map((e) => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  ) : (
                    <div>
                      <Label>Employee</Label>
                      <Input value={myEmployeeName} disabled className="bg-muted" />
                    </div>
                  )}
                  <div>
                    <Label>Leave Type</Label>
                    <Select value={formType} onValueChange={setFormType}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {LEAVE_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Start Date</Label>
                      <Input type="date" value={formStart} onChange={(e) => setFormStart(e.target.value)} />
                    </div>
                    <div>
                      <Label>End Date</Label>
                      <Input type="date" value={formEnd} onChange={(e) => setFormEnd(e.target.value)} />
                    </div>
                  </div>
                  <div>
                    <Label>Reason</Label>
                    <Textarea value={formReason} onChange={(e) => setFormReason(e.target.value)} placeholder="Optional reason..." />
                  </div>
                  <Button onClick={handleSubmit} disabled={submitting || (isAdmin && !formEmployee) || !formStart || !formEnd} className="w-full">
                    {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Submit Request"}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          )}

          {!canApplyLeave && !isAdmin && (
            <p className="text-xs text-muted-foreground">No employee profile linked. Contact your admin to apply leave.</p>
          )}
        </div>

        {/* Table */}
        <Card>
          <CardContent className="pt-6">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="table-header">
                    <th className="text-left py-3 px-4 rounded-l-lg">Employee</th>
                    <th className="text-left py-3 px-4">Type</th>
                    <th className="text-left py-3 px-4">Start</th>
                    <th className="text-left py-3 px-4">End</th>
                    <th className="text-left py-3 px-4">Reason</th>
                    <th className="text-center py-3 px-4">Status</th>
                    {isAdmin && <th className="text-center py-3 px-4 rounded-r-lg">Action</th>}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => (
                    <tr key={r.id} className="border-b border-border/50 last:border-0 hover:bg-muted/30 transition-colors">
                      <td className="py-3 px-4 font-medium text-foreground">{r.employee_name}</td>
                      <td className="py-3 px-4 text-muted-foreground capitalize">{r.leave_type.replace("_", " ")}</td>
                      <td className="py-3 px-4 text-muted-foreground">{format(new Date(r.start_date), "dd MMM yyyy")}</td>
                      <td className="py-3 px-4 text-muted-foreground">{format(new Date(r.end_date), "dd MMM yyyy")}</td>
                      <td className="py-3 px-4 text-muted-foreground max-w-[200px] truncate">{r.reason || "—"}</td>
                      <td className="py-3 px-4 text-center">
                        <Badge variant={statusColor(r.status)} className="text-[10px] capitalize">{r.status}</Badge>
                      </td>
                      {isAdmin && (
                        <td className="py-3 px-4 text-center">
                          {r.status === "pending" && (
                            <div className="flex gap-1 justify-center">
                              <Button size="sm" variant="outline" className="h-7 w-7 p-0" onClick={() => handleApprove(r.id)}>
                                <Check className="h-3 w-3 text-primary" />
                              </Button>
                              <Button size="sm" variant="outline" className="h-7 w-7 p-0" onClick={() => handleReject(r.id)}>
                                <X className="h-3 w-3 text-destructive" />
                              </Button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                  {filtered.length === 0 && (
                    <tr><td colSpan={isAdmin ? 7 : 6} className="py-8 text-center text-muted-foreground">No leave requests found.</td></tr>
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

export default Leave;
