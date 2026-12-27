export const MODULES = ["employees", "payroll", "payslips", "settings", "attendance", "leave", "announcements"] as const;
export type Module = (typeof MODULES)[number];
export type ModulePermissions = Record<Module, boolean>;

const ADMIN_ONLY_MODULES: readonly Module[] = ["employees", "payroll", "settings"];

export const isAdminOnlyModule = (module: Module) => ADMIN_ONLY_MODULES.includes(module);

export const isAdminRole = (role: string | null) => role === "admin" || role === "super_admin";

export function resolveModulePermissions(
  role: string | null,
  saved: { module: string; has_access: boolean }[] = [],
): ModulePermissions {
  const savedAccess = new Map(saved.map((p) => [p.module, p.has_access]));
  return Object.fromEntries(
    MODULES.map((module) => [
      module,
      isAdminRole(role) || (!isAdminOnlyModule(module) && (savedAccess.get(module) ?? true)),
    ]),
  ) as ModulePermissions;
}
