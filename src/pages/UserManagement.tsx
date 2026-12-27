import { useState, useEffect } from "react";
import { AppLayout } from "@/components/AppLayout";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { MODULES, isAdminOnlyModule, type Module } from "@/domain/moduleAccess";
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


const MODULE_LABELS: Record<Module, string> = {
  employees: "Employees",
  payroll: "Payroll",
  payslips: "Payslips",
  settings: "Settings",
  attendance: "Attendance",
  leave: "Leave",
  announcements: "Announcements",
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
      // Get profiles — scoped by company for non-super-admins
      let profileQuery = supabase.from("profiles").select("id, name, email, company_id");
      if (!isSuperAdmin && activeCompanyId) {
        profileQuery = profileQuery.eq("company_id", activeCompanyId);
      }
      const { data: profiles, error: profilesError } = await profileQuery;
      if (profilesError) throw profilesError;

      const { data: roles, error: rolesError } = await supabase
        .from("user_roles")
        .select("user_id, role");
      if (rolesError) throw rolesError;

      const { data: permissions, error: permError } = await supabase
        .from("module_permissions")
        .select("user_id, module, has_access");
      if (permError) throw permError;

      const roleMap = new Map(roles?.map((r) => [r.user_id, r.role]) ?? []);
      const permMap = new Map<string, Record<Module, boolean>>();

      permissions?.forEach((p) => {
        if (!permMap.has(p.user_id)) {
          permMap.set(p.user_id, { employees: true, payroll: true, payslips: true, settings: true, attendance: true, leave: true, announcements: true });
        }
        const userPerms = permMap.get(p.user_id)!;
        if (MODULES.includes(p.module as Module)) {
          userPerms[p.module as Module] = p.has_access;
        }
      });

      const userList: UserWithPermissions[] = (profiles ?? [])
        .filter((p) => p.id !== user?.id)
        .filter((p) => {
          // Super admin viewing: show users of the active company (or all if none selected)
          if (isSuperAdmin && activeCompanyId) {
            return (p as any).company_id === activeCompanyId;
          }
          return true;
        })
        .map((p) => ({
          id: p.id,
          email: p.email,
          name: p.name,
          role: roleMap.get(p.id) ?? "user",
          companyId: (p as any).company_id,
          permissions: permMap.get(p.id) ?? {
            employees: true,
            payroll: true,
            payslips: true,
            settings: true,
            attendance: true,
            leave: true,
            announcements: true,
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
        await supabase
          .from("user_roles")
          .update({ role: u.role as any })
          .eq("user_id", u.id);

        // Save company assignment
        if (isSuperAdmin && u.companyId) {
          await supabase
            .from("profiles")
            .update({ company_id: u.companyId } as any)
            .eq("id", u.id);
        }

        // Save module permissions
        for (const mod of MODULES) {
          const { error } = await supabase
            .from("module_permissions")
            .upsert(
              { user_id: u.id, module: mod, has_access: u.permissions[mod] },
              { onConflict: "user_id,module" }
            );
          if (error) throw error;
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
        <div className="glass rounded-3xl p-6">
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
                  <TableRow className="bg-foreground/[0.04]">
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
                          ) : isAdminOnlyModule(mod) ? (
                            <Checkbox checked={false} disabled className="opacity-50" title="Admins only" />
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
