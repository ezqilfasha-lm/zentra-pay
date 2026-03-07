import { useState, useEffect } from "react";
import { AppLayout } from "@/components/AppLayout";
import { db } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, Save, ShieldCheck, Users } from "lucide-react";
import { CreateUserDialog } from "@/components/CreateUserDialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  collection,
  getDocs,
  doc,
  updateDoc,
  setDoc,
  query,
  where,
} from "firebase/firestore";

const MODULES = ["employees", "payroll", "payslips", "settings"] as const;
type Module = (typeof MODULES)[number];

const MODULE_LABELS: Record<Module, string> = {
  employees: "Employees",
  payroll: "Payroll",
  payslips: "Payslips",
  settings: "Settings",
};

const ROLE_OPTIONS = ["admin", "moderator", "user"] as const;

interface UserWithPermissions {
  id: string;
  email: string;
  name: string;
  role: string;
  companyId: string | null;
  permissions: Record<Module, boolean>;
}

export default function UserManagement() {
  const { user, isSuperAdmin, activeCompanyId, companies } = useAuth();
  const [users, setUsers] = useState<UserWithPermissions[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    fetchUsers();
  }, [activeCompanyId]);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      // Get profiles
      const profilesSnap = await getDocs(collection(db, "profiles"));
      let profiles = profilesSnap.docs.map((d) => ({
        id: d.id,
        ...d.data(),
      } as any));
      
      // Filter by company if needed
      if (!isSuperAdmin && activeCompanyId) {
        profiles = profiles.filter((p) => p.company_id === activeCompanyId);
      }

      // Get user roles
      const rolesSnap = await getDocs(collection(db, "user_roles"));
      const roleMap = new Map(rolesSnap.docs.map((d) => [d.id, d.data().role]));

      // Get module permissions
      const permissionsSnap = await getDocs(collection(db, "module_permissions"));
      const permMap = new Map<string, Record<Module, boolean>>();

      permissionsSnap.docs.forEach((d) => {
        const data = d.data();
        if (!permMap.has(data.user_id)) {
          permMap.set(data.user_id, { employees: true, payroll: true, payslips: true, settings: true });
        }
        const userPerms = permMap.get(data.user_id)!;
        if (MODULES.includes(data.module as Module)) {
          userPerms[data.module as Module] = data.has_access;
        }
      });

      const userList: UserWithPermissions[] = profiles
        .filter((p) => p.id !== user?.uid)
        .filter((p) => {
          // Super admin viewing: show users of the active company (or all if none selected)
          if (isSuperAdmin && activeCompanyId) {
            return p.company_id === activeCompanyId;
          }
          return true;
        })
        .map((p) => ({
          id: p.id,
          email: p.email,
          name: p.name,
          role: roleMap.get(p.id) ?? "user",
          companyId: p.company_id,
          permissions: permMap.get(p.id) ?? {
            employees: true,
            payroll: true,
            payslips: true,
            settings: true,
          },
        }));

      setUsers(userList);
    } catch (err: any) {
      toast.error("Failed to load users: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const togglePermission = (userId: string, module: Module) => {
    setUsers((prev) =>
      prev.map((u) =>
        u.id === userId
          ? { ...u, permissions: { ...u.permissions, [module]: !u.permissions[module] } }
          : u
      )
    );
    setDirty(true);
  };

  const changeRole = (userId: string, newRole: string) => {
    setUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, role: newRole } : u))
    );
    setDirty(true);
  };

  const changeCompany = (userId: string, companyId: string) => {
    setUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, companyId } : u))
    );
    setDirty(true);
  };

  const savePermissions = async () => {
    setSaving(true);
    try {
      for (const u of users) {
        // Save role
        await setDoc(doc(db, "user_roles", u.id), { role: u.role }, { merge: true });

        // Save company assignment
        if (isSuperAdmin && u.companyId) {
          await updateDoc(doc(db, "profiles", u.id), { company_id: u.companyId });
        }

        // Save module permissions
        for (const mod of MODULES) {
          await setDoc(
            doc(db, "module_permissions", `${u.id}_${mod}`),
            { user_id: u.id, module: mod, has_access: u.permissions[mod] },
            { merge: true }
          );
        }
      }
      toast.success("User settings saved successfully");
      setDirty(false);
    } catch (err: any) {
      toast.error("Failed to save: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppLayout title="User Management">
      <div className="space-y-6">
        <div className="bg-card rounded-xl border p-6">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <ShieldCheck className="h-5 w-5 text-primary" />
              <div>
                <h3 className="font-semibold text-foreground">User Access Control</h3>
                <p className="text-xs text-muted-foreground">
                  Manage roles, company assignments, and module access for each user.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {dirty && (
                <Button onClick={savePermissions} disabled={saving} size="sm">
                  {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
                  Save Changes
                </Button>
              )}
              {isSuperAdmin && <CreateUserDialog onUserCreated={fetchUsers} />}
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : users.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Users className="h-10 w-10 text-muted-foreground/50 mb-3" />
              <p className="text-sm text-muted-foreground">No other users found in this company.</p>
            </div>
          ) : (
            <div className="rounded-lg border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead className="font-semibold">User</TableHead>
                    <TableHead className="font-semibold">Role</TableHead>
                    {isSuperAdmin && <TableHead className="font-semibold">Company</TableHead>}
                    {MODULES.map((mod) => (
                      <TableHead key={mod} className="text-center font-semibold">
                        {MODULE_LABELS[mod]}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell>
                        <div>
                          <p className="font-medium text-sm text-foreground">{u.name || "Unnamed"}</p>
                          <p className="text-xs text-muted-foreground">{u.email}</p>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Select value={u.role} onValueChange={(val) => changeRole(u.id, val)}>
                          <SelectTrigger className="h-8 w-28 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {ROLE_OPTIONS.map((r) => (
                              <SelectItem key={r} value={r} className="text-xs capitalize">{r}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      {isSuperAdmin && (
                        <TableCell>
                          <Select value={u.companyId || ""} onValueChange={(val) => changeCompany(u.id, val)}>
                            <SelectTrigger className="h-8 w-36 text-xs">
                              <SelectValue placeholder="Unassigned" />
                            </SelectTrigger>
                            <SelectContent>
                              {companies.map((c) => (
                                <SelectItem key={c.id} value={c.id} className="text-xs">{c.name}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                      )}
                      {MODULES.map((mod) => (
                        <TableCell key={mod} className="text-center">
                          {u.role === "admin" ? (
                            <Checkbox checked disabled className="opacity-50" />
                          ) : (
                            <Checkbox
                              checked={u.permissions[mod]}
                              onCheckedChange={() => togglePermission(u.id, mod)}
                            />
                          )}
                        </TableCell>
                      ))}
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
