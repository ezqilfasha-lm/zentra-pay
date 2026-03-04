import { useState, useEffect } from "react";
import { AppLayout } from "@/components/AppLayout";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, Save, ShieldCheck, Users } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const MODULES = ["employees", "payroll", "payslips", "settings"] as const;
type Module = (typeof MODULES)[number];

const MODULE_LABELS: Record<Module, string> = {
  employees: "Employees",
  payroll: "Payroll",
  payslips: "Payslips",
  settings: "Settings",
};

interface UserWithPermissions {
  id: string;
  email: string;
  name: string;
  role: string;
  permissions: Record<Module, boolean>;
}

export default function UserManagement() {
  const { user } = useAuth();
  const [users, setUsers] = useState<UserWithPermissions[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      // Get all profiles
      const { data: profiles, error: profilesError } = await supabase
        .from("profiles")
        .select("id, name, email");

      if (profilesError) throw profilesError;

      // Get all roles
      const { data: roles, error: rolesError } = await supabase
        .from("user_roles")
        .select("user_id, role");

      if (rolesError) throw rolesError;

      // Get all module permissions
      const { data: permissions, error: permError } = await supabase
        .from("module_permissions")
        .select("user_id, module, has_access");

      if (permError) throw permError;

      const roleMap = new Map(roles?.map((r) => [r.user_id, r.role]) ?? []);
      const permMap = new Map<string, Record<Module, boolean>>();

      permissions?.forEach((p) => {
        if (!permMap.has(p.user_id)) {
          permMap.set(p.user_id, { employees: true, payroll: true, payslips: true, settings: true });
        }
        const userPerms = permMap.get(p.user_id)!;
        if (MODULES.includes(p.module as Module)) {
          userPerms[p.module as Module] = p.has_access;
        }
      });

      const userList: UserWithPermissions[] = (profiles ?? [])
        .filter((p) => p.id !== user?.id) // Don't show current admin
        .map((p) => ({
          id: p.id,
          email: p.email,
          name: p.name,
          role: roleMap.get(p.id) ?? "user",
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
          ? {
              ...u,
              permissions: {
                ...u.permissions,
                [module]: !u.permissions[module],
              },
            }
          : u
      )
    );
    setDirty(true);
  };

  const savePermissions = async () => {
    setSaving(true);
    try {
      for (const u of users) {
        for (const mod of MODULES) {
          const { error } = await supabase
            .from("module_permissions")
            .upsert(
              {
                user_id: u.id,
                module: mod,
                has_access: u.permissions[mod],
              },
              { onConflict: "user_id,module" }
            );
          if (error) throw error;
        }
      }
      toast.success("Module permissions saved successfully");
      setDirty(false);
    } catch (err: any) {
      toast.error("Failed to save permissions: " + err.message);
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
                <h3 className="font-semibold text-foreground">Module Access Control</h3>
                <p className="text-xs text-muted-foreground">
                  Control which modules each user can access. Admins always have full access.
                </p>
              </div>
            </div>
            {dirty && (
              <Button onClick={savePermissions} disabled={saving} size="sm">
                {saving ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Save className="h-4 w-4 mr-2" />
                )}
                Save Changes
              </Button>
            )}
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : users.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Users className="h-10 w-10 text-muted-foreground/50 mb-3" />
              <p className="text-sm text-muted-foreground">No other users found.</p>
              <p className="text-xs text-muted-foreground/70">Add users from the backend to manage their access.</p>
            </div>
          ) : (
            <div className="rounded-lg border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead className="font-semibold">User</TableHead>
                    <TableHead className="font-semibold">Role</TableHead>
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
                        <Badge
                          variant={u.role === "admin" ? "default" : u.role === "moderator" ? "secondary" : "outline"}
                          className="capitalize text-xs"
                        >
                          {u.role}
                        </Badge>
                      </TableCell>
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
