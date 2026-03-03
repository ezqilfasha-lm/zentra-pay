import { useState } from "react";
import { AppLayout } from "@/components/AppLayout";
import { usePayrollStore } from "@/stores/payrollStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Search, Edit, Trash2, FileText } from "lucide-react";
import type { Employee, EmployeeStatus } from "@/domain/types";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

const Employees = () => {
  const { employees, addEmployee, updateEmployee, deleteEmployee, generatePayslipForEmployee } = usePayrollStore();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [payslipDialogOpen, setPayslipDialogOpen] = useState(false);
  const [payslipTarget, setPayslipTarget] = useState<Employee | null>(null);
  const [payslipMonth, setPayslipMonth] = useState(new Date().getMonth() + 1);
  const [payslipYear, setPayslipYear] = useState(new Date().getFullYear());

  const filtered = employees.filter(
    (e) =>
      e.name.toLowerCase().includes(search.toLowerCase()) ||
      e.position.toLowerCase().includes(search.toLowerCase()) ||
      e.icNumber.includes(search)
  );

  const [form, setForm] = useState({
    name: "", icNumber: "", position: "", taxNumber: "", epfNumber: "", socsoNumber: "", eisNumber: "", basicSalary: "", allowances: "", dateJoined: "", status: "ACTIVE" as EmployeeStatus,
  });

  const resetForm = () => {
    setForm({ name: "", icNumber: "", position: "", taxNumber: "", epfNumber: "", socsoNumber: "", eisNumber: "", basicSalary: "", allowances: "", dateJoined: "", status: "ACTIVE" });
    setEditingEmployee(null);
  };

  const openAdd = () => { resetForm(); setDialogOpen(true); };

  const openEdit = (emp: Employee) => {
    setEditingEmployee(emp);
    setForm({
      name: emp.name, icNumber: emp.icNumber, position: emp.position,
      taxNumber: emp.taxNumber, epfNumber: emp.epfNumber, socsoNumber: emp.socsoNumber,
      eisNumber: emp.eisNumber, basicSalary: emp.basicSalary.toString(),
      allowances: emp.allowances.toString(), dateJoined: emp.dateJoined, status: emp.status,
    });
    setDialogOpen(true);
  };

  const handleSubmit = () => {
    if (!form.name || !form.icNumber || !form.basicSalary) {
      toast.error("Please fill required fields");
      return;
    }
    const data = {
      name: form.name.trim(), icNumber: form.icNumber.trim(), position: form.position.trim(),
      taxNumber: form.taxNumber.trim(), epfNumber: form.epfNumber.trim(), socsoNumber: form.socsoNumber.trim(),
      eisNumber: form.eisNumber.trim(), basicSalary: parseFloat(form.basicSalary),
      allowances: parseFloat(form.allowances) || 0, dateJoined: form.dateJoined, status: form.status,
    };

    if (editingEmployee) {
      updateEmployee(editingEmployee.id, data);
      toast.success("Employee updated");
    } else {
      addEmployee(data);
      toast.success("Employee added");
    }
    setDialogOpen(false);
    resetForm();
  };

  const handleDelete = (id: string) => {
    deleteEmployee(id);
    toast.success("Employee removed");
  };

  const openPayslipGen = (emp: Employee) => {
    setPayslipTarget(emp);
    setPayslipMonth(new Date().getMonth() + 1);
    setPayslipYear(new Date().getFullYear());
    setPayslipDialogOpen(true);
  };

  const handleGeneratePayslip = () => {
    if (!payslipTarget) return;
    const ps = generatePayslipForEmployee(payslipTarget.id, payslipMonth, payslipYear);
    if (ps) {
      toast.success(`Payslip generated for ${payslipTarget.name}`);
      setPayslipDialogOpen(false);
      navigate(`/payslips?run=${ps.payrollRunId}`);
    } else {
      toast.error("Failed to generate payslip");
    }
  };

  const statusColor = (s: EmployeeStatus) => s === "ACTIVE" ? "default" : s === "INACTIVE" ? "secondary" : "destructive";
  const fmt = (n: number) => `RM ${n.toLocaleString("en-MY", { minimumFractionDigits: 2 })}`;
  const months = ["January","February","March","April","May","June","July","August","September","October","November","December"];

  return (
    <AppLayout title="Employees">
      <div className="space-y-6 animate-fade-in">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="relative w-full sm:w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search employees..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" />
          </div>
          <Dialog open={dialogOpen} onOpenChange={(o) => { setDialogOpen(o); if (!o) resetForm(); }}>
            <DialogTrigger asChild>
              <Button onClick={openAdd}><Plus className="h-4 w-4 mr-2" />Add Employee</Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>{editingEmployee ? "Edit Employee" : "Add New Employee"}</DialogTitle>
              </DialogHeader>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
                <div className="space-y-2"><Label>Full Name *</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
                <div className="space-y-2"><Label>IC Number *</Label><Input value={form.icNumber} onChange={(e) => setForm({ ...form, icNumber: e.target.value })} placeholder="XXXXXX-XX-XXXX" /></div>
                <div className="space-y-2"><Label>Position</Label><Input value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value })} /></div>
                <div className="space-y-2"><Label>Tax Number</Label><Input value={form.taxNumber} onChange={(e) => setForm({ ...form, taxNumber: e.target.value })} /></div>
                <div className="space-y-2"><Label>EPF Number</Label><Input value={form.epfNumber} onChange={(e) => setForm({ ...form, epfNumber: e.target.value })} /></div>
                <div className="space-y-2"><Label>SOCSO Number</Label><Input value={form.socsoNumber} onChange={(e) => setForm({ ...form, socsoNumber: e.target.value })} /></div>
                <div className="space-y-2"><Label>EIS Number</Label><Input value={form.eisNumber} onChange={(e) => setForm({ ...form, eisNumber: e.target.value })} /></div>
                <div className="space-y-2"><Label>Basic Salary (RM) *</Label><Input type="number" value={form.basicSalary} onChange={(e) => setForm({ ...form, basicSalary: e.target.value })} /></div>
                <div className="space-y-2"><Label>Allowances (RM)</Label><Input type="number" value={form.allowances} onChange={(e) => setForm({ ...form, allowances: e.target.value })} /></div>
                <div className="space-y-2"><Label>Date Joined</Label><Input type="date" value={form.dateJoined} onChange={(e) => setForm({ ...form, dateJoined: e.target.value })} /></div>
                <div className="space-y-2">
                  <Label>Status</Label>
                  <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v as EmployeeStatus })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ACTIVE">Active</SelectItem>
                      <SelectItem value="INACTIVE">Inactive</SelectItem>
                      <SelectItem value="TERMINATED">Terminated</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex justify-end gap-3 mt-6">
                <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
                <Button onClick={handleSubmit}>{editingEmployee ? "Update" : "Add"} Employee</Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        {/* Generate Payslip Dialog */}
        <Dialog open={payslipDialogOpen} onOpenChange={setPayslipDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Generate Payslip for {payslipTarget?.name}</DialogTitle>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-4 mt-4">
              <div className="space-y-2">
                <Label>Month</Label>
                <Select value={String(payslipMonth)} onValueChange={(v) => setPayslipMonth(Number(v))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {months.map((m, i) => <SelectItem key={i} value={String(i + 1)}>{m}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Year</Label>
                <Input type="number" value={payslipYear} onChange={(e) => setPayslipYear(Number(e.target.value))} />
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-4">
              <Button variant="outline" onClick={() => setPayslipDialogOpen(false)}>Cancel</Button>
              <Button onClick={handleGeneratePayslip}><FileText className="h-4 w-4 mr-2" />Generate</Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Table */}
        <div className="bg-card border rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="table-header">
                  <th className="text-left py-3 px-4">Name</th>
                  <th className="text-left py-3 px-4">IC Number</th>
                  <th className="text-left py-3 px-4">Position</th>
                  <th className="text-right py-3 px-4">Basic Salary</th>
                  <th className="text-right py-3 px-4">Allowances</th>
                  <th className="text-center py-3 px-4">Status</th>
                  <th className="text-center py-3 px-4">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((emp) => (
                  <tr key={emp.id} className="border-b border-border/50 last:border-0 hover:bg-muted/30 transition-colors">
                    <td className="py-3 px-4 font-medium text-foreground">{emp.name}</td>
                    <td className="py-3 px-4 font-mono text-xs text-muted-foreground">{emp.icNumber}</td>
                    <td className="py-3 px-4 text-muted-foreground">{emp.position}</td>
                    <td className="py-3 px-4 text-right font-mono text-foreground">{fmt(emp.basicSalary)}</td>
                    <td className="py-3 px-4 text-right font-mono text-foreground">{fmt(emp.allowances)}</td>
                    <td className="py-3 px-4 text-center">
                      <Badge variant={statusColor(emp.status)} className="text-[10px]">{emp.status}</Badge>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openPayslipGen(emp)} title="Generate Payslip">
                          <FileText className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(emp)}>
                          <Edit className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => handleDelete(emp.id)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-muted-foreground">No employees found</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppLayout>
  );
};

export default Employees;
