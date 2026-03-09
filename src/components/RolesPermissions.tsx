import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";
// import { supabase } from "@/integrations/supabase/client";
import { getMany, getWhere, insertOne, updateOne, deleteOne } from "@/firebase/firestore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Plus, Edit, Trash2, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

const MODULES = [
  { key: "dashboard", label: "Dashboard" },
  { key: "employees", label: "HR / Employees" },
  { key: "payroll", label: "Payroll" },
  { key: "attendance", label: "Attendance" },
  { key: "leave", label: "Leave" },
  { key: "payslips", label: "Payslips" },
  { key: "announcements", label: "Announcements" },
  { key: "settings", label: "Settings" },
] as const;

type Permissions = Record<string, boolean>;

interface CustomRole {
  id: string;
  company_id: string;
  name: string;
  permissions: Permissions;
  created_at: string;
}

const defaultPermissions = (): Permissions =>
  Object.fromEntries(MODULES.map((m) => [m.key, false]));

const SYSTEM_ROLES = ["super admin", "admin", "super_admin"];

export function RolesPermissions() {
  const { activeCompanyId, isSuperAdmin, role } = useAuth();
  const [roles, setRoles] = useState<CustomRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<CustomRole | null>(null);
  const [formName, setFormName] = useState("");
  const [formPerms, setFormPerms] = useState<Permissions>(defaultPermissions());
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CustomRole | null>(null);

  const canManage = isSuperAdmin || role === "admin";

  const fetchRoles = useCallback(async () => {
    setLoading(true);
    let data: CustomRole[] | null = null;
    let error: Error | null = null;

    if (!isSuperAdmin && activeCompanyId) {
      const res = await getWhere<CustomRole>(
        "custom_roles",
        "company_id",
        "==",
        activeCompanyId,
        { field: "created_at", asc: true }
      );
      data = res.data || null;
      error = res.error;
    } else {
      const res = await getMany<CustomRole>("custom_roles", {
        orderByField: "created_at",
        orderAsc: true,
      });
      data = res.data || null;
      error = res.error;
    }
    if (error) {
      toast.error("Failed to load roles");
    } else {
      setRoles(
        (data || []).map((r: any) => ({
          ...r,
          permissions: typeof r.permissions === "object" ? r.permissions : {},
        }))
      );
    }
    setLoading(false);
  }, [activeCompanyId, isSuperAdmin]);

  useEffect(() => {
    fetchRoles();
  }, [fetchRoles]);

  const openCreate = () => {
    setEditing(null);
    setFormName("");
    setFormPerms(defaultPermissions());
    setDialogOpen(true);
  };

  const openEdit = (r: CustomRole) => {
    setEditing(r);
    setFormName(r.name);
    const perms = defaultPermissions();
    Object.entries(r.permissions).forEach(([k, v]) => {
      if (k in perms) perms[k] = !!v;
    });
    setFormPerms(perms);
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!formName.trim()) {
      toast.error("Role name is required");
      return;
    }
    if (SYSTEM_ROLES.includes(formName.trim().toLowerCase())) {
      toast.error("Cannot use system role names");
      return;
    }
    if (!activeCompanyId && !isSuperAdmin) {
      toast.error("No company selected");
      return;
    }

    setSaving(true);
    const companyId = activeCompanyId!;

    if (editing) {
      const { error } = await updateOne("custom_roles", editing.id, {
        name: formName.trim(),
        permissions: formPerms,
      });
      if (error) {
        toast.error(error.message.includes("unique") ? "Role name already exists" : "Failed to update role");
      } else {
        toast.success("Role updated");
        setDialogOpen(false);
        fetchRoles();
      }
    } else {
      const { error } = await insertOne("custom_roles", {
        company_id: companyId,
        name: formName.trim(),
        permissions: formPerms,
      });
      if (error) {
        toast.error(error.message.includes("unique") ? "Role name already exists" : "Failed to create role");
      } else {
        toast.success("Role created");
        setDialogOpen(false);
        fetchRoles();
      }
    }
    setSaving(false);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await deleteOne("custom_roles", deleteTarget.id);
    if (error) {
      toast.error("Failed to delete role");
    } else {
      toast.success("Role deleted");
      fetchRoles();
    }
    setDeleteTarget(null);
  };

  const enabledCount = (perms: Permissions) =>
    Object.values(perms).filter(Boolean).length;

  if (!canManage) return null;

  return (
    <div className="bg-card border rounded-xl p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="font-semibold text-foreground flex items-center gap-2">
            <ShieldCheck className="h-5 w-5" />
            Roles & Permissions
          </h3>
          <p className="text-xs text-muted-foreground mt-1">
            Create custom roles with specific module access for your team.
          </p>
        </div>
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-4 w-4 mr-2" />
          Create Role
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : roles.length === 0 ? (
        <div className="text-center py-8 text-sm text-muted-foreground border border-dashed rounded-lg">
          No custom roles yet. Create one to assign specific permissions to employees.
        </div>
      ) : (
        <div className="space-y-2">
          {roles.map((r) => (
            <div
              key={r.id}
              className="flex items-center justify-between border rounded-lg px-4 py-3 hover:bg-muted/30 transition-colors"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-foreground">{r.name}</span>
                  <Badge variant="secondary" className="text-[10px]">
                    {enabledCount(r.permissions)}/{MODULES.length} modules
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {MODULES.filter((m) => r.permissions[m.key])
                    .map((m) => m.label)
                    .join(", ") || "No modules enabled"}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(r)}>
                  <Edit className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-destructive hover:text-destructive"
                  onClick={() => setDeleteTarget(r)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={(o) => { setDialogOpen(o); if (!o) setEditing(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Role" : "Create Role"}</DialogTitle>
            <DialogDescription>
              {editing ? "Update role name and module permissions." : "Define a new role with specific module access."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div className="space-y-2">
              <Label>Role Name</Label>
              <Input
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="e.g. Clinic Assistant"
              />
            </div>
            <Separator />
            <div className="space-y-3">
              <Label className="text-xs text-muted-foreground uppercase tracking-wider">Module Permissions</Label>
              {MODULES.map((m) => (
                <div key={m.key} className="flex items-center justify-between">
                  <span className="text-sm text-foreground">{m.label}</span>
                  <Switch
                    checked={formPerms[m.key] ?? false}
                    onCheckedChange={(v) => setFormPerms({ ...formPerms, [m.key]: v })}
                  />
                </div>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-3 mt-4">
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {editing ? "Update" : "Create"} Role
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={(o) => { if (!o) setDeleteTarget(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete Role</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete "<strong>{deleteTarget?.name}</strong>"? Employees assigned this role will lose their role assignment.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-3 mt-4">
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete}>Delete</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
