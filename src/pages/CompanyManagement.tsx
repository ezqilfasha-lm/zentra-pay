import { useState, useEffect } from "react";
import { AppLayout } from "@/components/AppLayout";
import { db } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Building2, Plus, Edit, Loader2, Save, Users, Trash2 } from "lucide-react";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  collection,
  doc,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  getDoc,
} from "firebase/firestore";

interface Company {
  id: string;
  name: string;
  registration_number: string;
  address: string;
  created_at: string;
}

interface UserProfile {
  id: string;
  name: string;
  email: string;
  company_id: string | null;
  role: string;
}

export default function CompanyManagement() {
  const { refreshCompanies } = useAuth();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<Company | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: "", registration_number: "", address: "" });
  const [assignDialogOpen, setAssignDialogOpen] = useState(false);
  const [assignUserId, setAssignUserId] = useState("");
  const [assignCompanyId, setAssignCompanyId] = useState("");
  const [assignSaving, setAssignSaving] = useState(false);

  useEffect(() => { fetchData(); }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      // Get companies ordered by name
      const companiesSnap = await getDocs(
        query(collection(db, "companies"), orderBy("name"))
      );
      const companiesList: Company[] = companiesSnap.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      } as Company));
      setCompanies(companiesList);

      // Get profiles
      const profilesSnap = await getDocs(collection(db, "profiles"));
      const profilesList = profilesSnap.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      } as any));

      // Get user roles
      const rolesSnap = await getDocs(collection(db, "user_roles"));
      const roleMap = new Map(rolesSnap.docs.map((doc) => [doc.id, doc.data().role]));

      const userList = profilesList.map((p) => ({
        ...p,
        role: roleMap.get(p.id) || "user",
      }));
      setUsers(userList);
    } catch (error) {
      console.error("Error fetching data:", error);
      toast.error("Failed to load data");
    }
    setLoading(false);
  };

  const openAdd = () => {
    setForm({ name: "", registration_number: "", address: "" });
    setEditingCompany(null);
    setDialogOpen(true);
  };

  const openEdit = (c: Company) => {
    setEditingCompany(c);
    setForm({ name: c.name, registration_number: c.registration_number, address: c.address });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.name.trim()) { toast.error("Company name is required"); return; }
    setSaving(true);
    try {
      if (editingCompany) {
        await updateDoc(doc(db, "companies", editingCompany.id), {
          name: form.name,
          registration_number: form.registration_number,
          address: form.address,
        });
        toast.success("Company updated");
      } else {
        await addDoc(collection(db, "companies"), {
          name: form.name,
          registration_number: form.registration_number,
          address: form.address,
          created_at: new Date().toISOString(),
        });
        toast.success("Company created");
      }
    } catch (error: any) {
      toast.error(error.message || "Failed to save company");
    }
    setSaving(false);
    setDialogOpen(false);
    await fetchData();
    await refreshCompanies();
  };

  const handleDelete = async (company: Company) => {
    const usersInCompany = users.filter(u => u.company_id === company.id);
    if (usersInCompany.length > 0) {
      toast.error("Cannot delete company with assigned users. Reassign them first.");
      return;
    }
    try {
      await deleteDoc(doc(db, "companies", company.id));
      toast.success("Company deleted");
      await fetchData();
      await refreshCompanies();
    } catch (error: any) {
      toast.error(error.message || "Failed to delete company");
    }
  };

  const openAssign = (userId: string) => {
    const user = users.find(u => u.id === userId);
    setAssignUserId(userId);
    setAssignCompanyId(user?.company_id || "");
    setAssignDialogOpen(true);
  };

  const handleAssign = async () => {
    setAssignSaving(true);
    try {
      await updateDoc(doc(db, "profiles", assignUserId), {
        company_id: assignCompanyId || null,
      });
      toast.success("User assigned to company");
    } catch (error: any) {
      toast.error(error.message || "Failed to assign user");
    }
    setAssignSaving(false);
    setAssignDialogOpen(false);
    await fetchData();
  };

  const getCompanyName = (companyId: string | null) => {
    if (!companyId) return "Unassigned";
    return companies.find(c => c.id === companyId)?.name || "Unknown";
  };

  return (
    <AppLayout title="Company Management">
      <div className="space-y-8 animate-fade-in">
        {/* Companies Section */}
        <div className="bg-card rounded-xl border p-6">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <Building2 className="h-5 w-5 text-primary" />
              <div>
                <h3 className="font-semibold text-foreground">Companies</h3>
                <p className="text-xs text-muted-foreground">Create and manage companies</p>
              </div>
            </div>
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button size="sm" onClick={openAdd}><Plus className="h-4 w-4 mr-2" />Add Company</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{editingCompany ? "Edit Company" : "Add Company"}</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 mt-4">
                  <div className="space-y-2">
                    <Label>Company Name *</Label>
                    <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label>Registration Number</Label>
                    <Input value={form.registration_number} onChange={e => setForm({ ...form, registration_number: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label>Address</Label>
                    <Input value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} />
                  </div>
                  <div className="flex justify-end gap-3">
                    <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
                    <Button onClick={handleSave} disabled={saving}>
                      {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                      <Save className="h-4 w-4 mr-2" />{editingCompany ? "Update" : "Create"}
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : companies.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <Building2 className="h-10 w-10 mx-auto mb-3 opacity-50" />
              <p className="text-sm">No companies yet. Create your first company above.</p>
            </div>
          ) : (
            <div className="rounded-lg border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead className="font-semibold">Company</TableHead>
                    <TableHead className="font-semibold">Registration</TableHead>
                    <TableHead className="font-semibold">Users</TableHead>
                    <TableHead className="text-center font-semibold">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {companies.map(c => {
                    const userCount = users.filter(u => u.company_id === c.id).length;
                    return (
                      <TableRow key={c.id}>
                        <TableCell>
                          <p className="font-medium text-foreground">{c.name}</p>
                          {c.address && <p className="text-xs text-muted-foreground">{c.address}</p>}
                        </TableCell>
                        <TableCell className="text-muted-foreground text-sm">{c.registration_number || "—"}</TableCell>
                        <TableCell><Badge variant="secondary">{userCount} user{userCount !== 1 ? "s" : ""}</Badge></TableCell>
                        <TableCell className="text-center">
                          <div className="flex items-center justify-center gap-1">
                            <Button variant="ghost" size="sm" onClick={() => openEdit(c)}>
                              <Edit className="h-3.5 w-3.5" />
                            </Button>
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive">
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>Delete Company</AlertDialogTitle>
                                  <AlertDialogDescription>
                                    Are you sure you want to delete <strong>{c.name}</strong>? This action cannot be undone.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                                  <AlertDialogAction onClick={() => handleDelete(c)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                                    Delete
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </div>

        {/* User Assignment Section */}
        <div className="bg-card rounded-xl border p-6">
          <div className="flex items-center gap-3 mb-6">
            <Users className="h-5 w-5 text-primary" />
            <div>
              <h3 className="font-semibold text-foreground">User Company Assignment</h3>
              <p className="text-xs text-muted-foreground">Assign users to companies</p>
            </div>
          </div>

          <Dialog open={assignDialogOpen} onOpenChange={setAssignDialogOpen}>
            <DialogContent>
              <DialogHeader><DialogTitle>Assign User to Company</DialogTitle></DialogHeader>
              <div className="space-y-4 mt-4">
                <div className="space-y-2">
                  <Label>Company</Label>
                  <Select value={assignCompanyId} onValueChange={setAssignCompanyId}>
                    <SelectTrigger><SelectValue placeholder="Select company" /></SelectTrigger>
                    <SelectContent>
                      {companies.map(c => (
                        <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex justify-end gap-3">
                  <Button variant="outline" onClick={() => setAssignDialogOpen(false)}>Cancel</Button>
                  <Button onClick={handleAssign} disabled={assignSaving}>
                    {assignSaving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                    Assign
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>

          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <div className="rounded-lg border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead className="font-semibold">User</TableHead>
                    <TableHead className="font-semibold">Role</TableHead>
                    <TableHead className="font-semibold">Company</TableHead>
                    <TableHead className="text-center font-semibold">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.filter(u => u.role !== "super_admin").map(u => (
                    <TableRow key={u.id}>
                      <TableCell>
                        <p className="font-medium text-foreground">{u.name || "Unnamed"}</p>
                        <p className="text-xs text-muted-foreground">{u.email}</p>
                      </TableCell>
                      <TableCell>
                        <Badge variant={u.role === "admin" ? "default" : "outline"} className="capitalize text-xs">{u.role}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={u.company_id ? "secondary" : "destructive"} className="text-xs">
                          {getCompanyName(u.company_id)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center">
                        <Button variant="ghost" size="sm" onClick={() => openAssign(u.id)}>
                          <Building2 className="h-3.5 w-3.5 mr-1" />Assign
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
