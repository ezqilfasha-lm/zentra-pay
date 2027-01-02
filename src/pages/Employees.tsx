import { useState, useEffect } from "react";
import { AppLayout } from "@/components/AppLayout";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { usePayrollStore } from "@/stores/payrollStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Plus, Search, Edit, Trash2, FileText, CirclePlus, X, Loader2 } from "lucide-react";
import { ContributionSummary } from "@/components/ContributionSummary";
import type { Employee, EmployeeStatus, CustomPayItem, CustomItemType, CustomItemFrequency } from "@/domain/types";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

interface CustomRoleOption {
  id: string;
  name: string;
  permissions: Record<string, boolean>;
}

const emptyCustomItem = (): CustomPayItem => ({
  id: `ci-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  name: "",
  type: "earning",
  frequency: "fixed",
  amount: 0,
  affectsStatutory: false,
  active: true,
});

const Employees = () => {
  const { employees, addEmployee, updateEmployee, deleteEmployee, generatePayslipForEmployee, fetchAll, initialized, loading } = usePayrollStore();
  const { activeCompanyId } = useAuth();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [payslipDialogOpen, setPayslipDialogOpen] = useState(false);
  const [payslipTarget, setPayslipTarget] = useState<Employee | null>(null);
  const [payslipMonth, setPayslipMonth] = useState(new Date().getMonth() + 1);
  const [payslipYear, setPayslipYear] = useState(new Date().getFullYear());
  const [customItems, setCustomItems] = useState<CustomPayItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [customRoles, setCustomRoles] = useState<CustomRoleOption[]>([]);
  const [employeeRoleMap, setEmployeeRoleMap] = useState<Record<string, string>>({});

  useEffect(() => {
    fetchAll(activeCompanyId);
    // Fetch custom roles for this company
    if (activeCompanyId) {
      supabase
        .from("custom_roles")
        .select("id, name, permissions")
        .eq("company_id", activeCompanyId)
        .order("name")
        .then(({ data }) => setCustomRoles((data as CustomRoleOption[]) || []));
      // Fetch employee role assignments
      supabase
        .from("employees")
        .select("id, custom_role_id")
        .eq("company_id", activeCompanyId)
        .then(({ data }) => {
          const map: Record<string, string> = {};
          data?.forEach((e: any) => { if (e.custom_role_id) map[e.id] = e.custom_role_id; });
          setEmployeeRoleMap(map);
        });
    }
  }, [activeCompanyId, fetchAll]);

  const filtered = employees.filter(
    (e) =>
      e.name.toLowerCase().includes(search.toLowerCase()) ||
      e.position.toLowerCase().includes(search.toLowerCase()) ||
      e.icNumber.includes(search)
  );

  const [form, setForm] = useState({
    name: "", email: "", icNumber: "", position: "", taxNumber: "", epfNumber: "", socsoNumber: "", eisNumber: "", basicSalary: "", allowances: "", dateJoined: "", status: "ACTIVE" as EmployeeStatus, isForeignWorker: false, isPermanentResident: false, dateOfBirth: "", skbbkOptedOut: false, employeeNo: "", department: "", bankName: "", bankAccount: "",
  });

  const resetForm = () => {
    setForm({ name: "", email: "", icNumber: "", position: "", taxNumber: "", epfNumber: "", socsoNumber: "", eisNumber: "", basicSalary: "", allowances: "", dateJoined: "", status: "ACTIVE", isForeignWorker: false, isPermanentResident: false, dateOfBirth: "", skbbkOptedOut: false, employeeNo: "", department: "", bankName: "", bankAccount: "" });
    setEditingEmployee(null);
    setCustomItems([]);
  };

  const openAdd = () => { resetForm(); setDialogOpen(true); };

  const openEdit = (emp: Employee) => {
    setEditingEmployee(emp);
    setForm({
      name: emp.name, email: emp.email || "", icNumber: emp.icNumber, position: emp.position,
      taxNumber: emp.taxNumber, epfNumber: emp.epfNumber, socsoNumber: emp.socsoNumber,
      eisNumber: emp.eisNumber, basicSalary: emp.basicSalary.toString(),
      allowances: emp.allowances.toString(), dateJoined: emp.dateJoined, status: emp.status,
      isForeignWorker: emp.isForeignWorker || false, isPermanentResident: emp.isPermanentResident || false, dateOfBirth: emp.dateOfBirth || "", skbbkOptedOut: emp.skbbkOptedOut || false,
      employeeNo: emp.employeeNo || "", department: emp.department || "", bankName: emp.bankName || "", bankAccount: emp.bankAccount || "",
    });
    setCustomItems(emp.customPayItems ? [...emp.customPayItems] : []);
    setDialogOpen(true);
  };

  const handleSubmit = async () => {
    if (!form.name || !form.icNumber || !form.basicSalary) {
      toast.error("Please fill required fields");
      return;
    }
    const validItems = customItems.filter((i) => i.name.trim() && i.amount > 0);

    const data = {
      name: form.name.trim(), email: form.email.trim() || undefined, icNumber: form.icNumber.trim(), position: form.position.trim(),
      taxNumber: form.taxNumber.trim(), epfNumber: form.epfNumber.trim(), socsoNumber: form.socsoNumber.trim(),
      eisNumber: form.eisNumber.trim(), basicSalary: parseFloat(form.basicSalary),
      allowances: parseFloat(form.allowances) || 0, dateJoined: form.dateJoined, status: form.status,
      isForeignWorker: form.isForeignWorker, isPermanentResident: !form.isForeignWorker && form.isPermanentResident, dateOfBirth: form.isForeignWorker ? form.dateOfBirth : "", skbbkOptedOut: !form.isForeignWorker && form.skbbkOptedOut,
      employeeNo: form.employeeNo.trim(), department: form.department.trim(), bankName: form.bankName.trim(), bankAccount: form.bankAccount.trim(),
      customPayItems: validItems,
    };

    setSaving(true);
    const saved = editingEmployee
      ? await updateEmployee(editingEmployee.id, data)
      : await addEmployee(data, activeCompanyId!);
    setSaving(false);
    if (!saved) {
      toast.error("Failed to save employee");
      return;
    }
    toast.success(editingEmployee ? "Employee updated" : "Employee added");
    setDialogOpen(false);
    resetForm();
  };

  const handleDelete = async (id: string) => {
    if (await deleteEmployee(id)) toast.success("Employee removed");
    else toast.error("Failed to remove employee");
  };

  const openPayslipGen = (emp: Employee) => {
    setPayslipTarget(emp);
    setPayslipMonth(new Date().getMonth() + 1);
    setPayslipYear(new Date().getFullYear());
    setPayslipDialogOpen(true);
  };

  const handleGeneratePayslip = async () => {
    if (!payslipTarget) return;
    setSaving(true);
    const ps = await generatePayslipForEmployee(payslipTarget.id, payslipMonth, payslipYear, activeCompanyId!);
    setSaving(false);
    if (ps) {
      toast.success(`Payslip generated for ${payslipTarget.name}`);
      setPayslipDialogOpen(false);
      navigate(`/payslips?run=${ps.payrollRunId}`);
    } else {
      toast.error("Failed to generate payslip");
    }
  };

  const addCustomItem = () => setCustomItems([...customItems, emptyCustomItem()]);
  const removeCustomItem = (id: string) => setCustomItems(customItems.filter((i) => i.id !== id));
  const updateCustomItem = (id: string, updates: Partial<CustomPayItem>) => {
    setCustomItems(customItems.map((i) => (i.id === id ? { ...i, ...updates } : i)));
  };

  const statusColor = (s: EmployeeStatus) => s === "ACTIVE" ? "default" : s === "INACTIVE" ? "secondary" : "destructive";
  const fmt = (n: number) => `RM ${n.toLocaleString("en-MY", { minimumFractionDigits: 2 })}`;
  const months = ["January","February","March","April","May","June","July","August","September","October","November","December"];

  if (loading && !initialized) {
    return (
      <AppLayout title="Employees">
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </AppLayout>
    );
  }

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
                <div className="space-y-2"><Label>Email (Optional)</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="employee@email.com" /></div>
                <div className="space-y-2"><Label>Position</Label><Input value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value })} /></div>
                <div className="space-y-2"><Label htmlFor="employee-no">Employee No.</Label><Input id="employee-no" value={form.employeeNo} onChange={(e) => setForm({ ...form, employeeNo: e.target.value })} /></div>
                <div className="space-y-2"><Label htmlFor="department">Department</Label><Input id="department" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} /></div>
                <div className="space-y-2"><Label>Tax Number</Label><Input value={form.taxNumber} onChange={(e) => setForm({ ...form, taxNumber: e.target.value })} /></div>
                <div className="space-y-2"><Label>EPF Number</Label><Input value={form.epfNumber} onChange={(e) => setForm({ ...form, epfNumber: e.target.value })} /></div>
                <div className="space-y-2"><Label>SOCSO Number</Label><Input value={form.socsoNumber} onChange={(e) => setForm({ ...form, socsoNumber: e.target.value })} /></div>
                <div className="space-y-2"><Label>EIS Number</Label><Input value={form.eisNumber} onChange={(e) => setForm({ ...form, eisNumber: e.target.value })} /></div>
                <div className="space-y-2"><Label>Basic Salary (RM) *</Label><Input type="number" value={form.basicSalary} onChange={(e) => setForm({ ...form, basicSalary: e.target.value })} /></div>
                <div className="space-y-2"><Label>Allowances (RM)</Label><Input type="number" value={form.allowances} onChange={(e) => setForm({ ...form, allowances: e.target.value })} /></div>
                <div className="space-y-2"><Label htmlFor="bank-name">Bank</Label><Input id="bank-name" value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} placeholder="Maybank" /></div>
                <div className="space-y-2"><Label htmlFor="bank-account">Bank Account No.</Label><Input id="bank-account" value={form.bankAccount} onChange={(e) => setForm({ ...form, bankAccount: e.target.value })} inputMode="numeric" autoComplete="off" /></div>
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
                <div className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <Label htmlFor="foreign-worker">Foreign worker</Label>
                    <p className="text-xs text-muted-foreground mt-0.5">On a work pass. EPF is 2% each, no EIS, and Lindung 24 Jam is mandatory</p>
                  </div>
                  <Switch id="foreign-worker" checked={form.isForeignWorker} onCheckedChange={(v) => setForm({ ...form, isForeignWorker: v })} />
                </div>
                <div className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <Label htmlFor="permanent-resident">Permanent resident</Label>
                    <p className="text-xs text-muted-foreground mt-0.5">Not a citizen. Changes EPF from age 60</p>
                  </div>
                  <Switch id="permanent-resident" checked={!form.isForeignWorker && form.isPermanentResident} disabled={form.isForeignWorker} onCheckedChange={(v) => setForm({ ...form, isPermanentResident: v })} />
                </div>
                <div className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <Label htmlFor="skbbk-opt-out">Opted out of Lindung 24 Jam</Label>
                    <p className="text-xs text-muted-foreground mt-0.5">Malaysian employees only, registered with PERKESO</p>
                  </div>
                  <Switch id="skbbk-opt-out" checked={!form.isForeignWorker && form.skbbkOptedOut} disabled={form.isForeignWorker} onCheckedChange={(v) => setForm({ ...form, skbbkOptedOut: v })} />
                </div>
                {form.isForeignWorker && (
                  <div className="space-y-2"><Label htmlFor="date-of-birth">Date of Birth</Label><Input id="date-of-birth" type="date" value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} /></div>
                )}
                <ContributionSummary employee={form} />
              </div>

              {/* Custom Earnings & Deductions */}
              <Separator className="my-6" />
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">Custom Earnings & Deductions</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">Add fixed, one-time, or percentage-based items tied to this employee</p>
                  </div>
                  <Button variant="outline" size="sm" onClick={addCustomItem} className="gap-1.5">
                    <CirclePlus className="h-3.5 w-3.5" />Add Item
                  </Button>
                </div>

                {customItems.length === 0 && (
                  <p className="text-xs text-muted-foreground text-center py-4 border border-dashed rounded-lg">
                    No custom items. Click "Add Item" to add earnings or deductions.
                  </p>
                )}

                {customItems.map((item) => (
                  <div key={item.id} className="border rounded-lg p-3 space-y-3 bg-foreground/[0.04]">
                    <div className="flex items-start gap-2">
                      <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <Input placeholder="Item name" value={item.name} onChange={(e) => updateCustomItem(item.id, { name: e.target.value })} className="text-sm" />
                        <Select value={item.type} onValueChange={(v) => updateCustomItem(item.id, { type: v as CustomItemType })}>
                          <SelectTrigger className="text-sm"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="earning">Earning</SelectItem>
                            <SelectItem value="deduction">Deduction</SelectItem>
                          </SelectContent>
                        </Select>
                        <Select value={item.frequency} onValueChange={(v) => updateCustomItem(item.id, { frequency: v as CustomItemFrequency })}>
                          <SelectTrigger className="text-sm"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="fixed">Fixed Monthly</SelectItem>
                            <SelectItem value="one-time">One-Time</SelectItem>
                            <SelectItem value="percentage">% of Basic</SelectItem>
                          </SelectContent>
                        </Select>
                        <Input type="number" placeholder={item.frequency === "percentage" ? "%" : "RM"} value={item.amount || ""} onChange={(e) => updateCustomItem(item.id, { amount: parseFloat(e.target.value) || 0 })} className="text-sm" />
                      </div>
                      <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 text-destructive" onClick={() => removeCustomItem(item.id)}>
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="flex items-center gap-2">
                        <Switch checked={item.affectsStatutory} onCheckedChange={(v) => updateCustomItem(item.id, { affectsStatutory: v })} className="scale-75" />
                        <span className="text-xs text-muted-foreground">Affects statutory (EPF/SOCSO/EIS/PCB)</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Switch checked={item.active} onCheckedChange={(v) => updateCustomItem(item.id, { active: v })} className="scale-75" />
                        <span className="text-xs text-muted-foreground">Active</span>
                      </div>
                      {item.frequency === "percentage" && form.basicSalary && (
                        <span className="text-xs text-muted-foreground ml-auto">
                          = RM {((parseFloat(form.basicSalary) * item.amount / 100) || 0).toFixed(2)}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-3 mt-6">
                <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
                <Button onClick={handleSubmit} disabled={saving}>
                  {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  {editingEmployee ? "Update" : "Add"} Employee
                </Button>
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
              <Button onClick={handleGeneratePayslip} disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                <FileText className="h-4 w-4 mr-2" />Generate
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Table */}
        <div className="glass rounded-3xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="table-header">
                  <th className="text-left py-3 px-4">Name</th>
                  <th className="text-left py-3 px-4">IC Number</th>
                  <th className="text-left py-3 px-4">Position</th>
                  <th className="text-left py-3 px-4">Role</th>
                  <th className="text-right py-3 px-4">Basic Salary</th>
                  <th className="text-right py-3 px-4">Allowances</th>
                  <th className="text-center py-3 px-4">Custom Items</th>
                  <th className="text-center py-3 px-4">Status</th>
                  <th className="text-center py-3 px-4">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((emp) => {
                  const itemCount = (emp.customPayItems || []).filter((i) => i.active).length;
                  return (
                    <tr key={emp.id} className="border-b border-foreground/10 last:border-0 hover:bg-surface/40 transition-colors">
                      <td className="py-3 px-4 font-medium text-foreground">{emp.name}</td>
                      <td className="py-3 px-4 tabular-nums text-xs text-muted-foreground">{emp.icNumber}</td>
                      <td className="py-3 px-4 text-muted-foreground">{emp.position}</td>
                      <td className="py-3 px-4">
                        {/* NOTE: custom_role_id is a display-only tag on the employee
                            record. Employees are not auth users, so this does NOT grant
                            or restrict any access — app authorization is driven entirely
                            by user_roles + module_permissions. Kept for labelling only. */}
                        <Select
                          value={employeeRoleMap[emp.id] || "none"}
                          onValueChange={async (val) => {
                            const roleId = val === "none" ? null : val;
                            await supabase.from("employees").update({ custom_role_id: roleId } as any).eq("id", emp.id);
                            setEmployeeRoleMap((prev) => {
                              const next = { ...prev };
                              if (roleId) next[emp.id] = roleId;
                              else delete next[emp.id];
                              return next;
                            });
                            toast.success("Role updated");
                          }}
                        >
                          <SelectTrigger className="h-7 text-xs w-32">
                            <SelectValue placeholder="No role" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">No role</SelectItem>
                            {customRoles.map((r) => (
                              <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-foreground">{fmt(emp.basicSalary)}</td>
                      <td className="py-3 px-4 text-right tabular-nums text-foreground">{fmt(emp.allowances)}</td>
                      <td className="py-3 px-4 text-center">
                        {itemCount > 0 ? (
                          <Badge variant="secondary" className="text-[10px]">{itemCount} item{itemCount > 1 ? "s" : ""}</Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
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
                          <ConfirmDialog
                            trigger={
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive">
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            }
                            title="Remove Employee"
                            description={<>Are you sure you want to remove <strong>{emp.name}</strong>? They will no longer appear here or in new payroll runs. Their existing payslips are kept.</>}
                            confirmLabel="Remove"
                            destructive
                            onConfirm={() => handleDelete(emp.id)}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-muted-foreground">No employees found</td>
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
