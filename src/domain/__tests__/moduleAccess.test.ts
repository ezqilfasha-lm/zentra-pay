import { describe, expect, it } from "vitest";
import { MODULES, resolveModulePermissions } from "../moduleAccess";

const everyModuleSavedAs = (has_access: boolean) => MODULES.map((module) => ({ module, has_access }));

describe("resolveModulePermissions", () => {
  it.each(["admin", "super_admin"])("gives %s every module regardless of saved rows", (role) => {
    expect(Object.values(resolveModulePermissions(role, everyModuleSavedAs(false)))).not.toContain(false);
  });

  it.each(["user", "moderator", null])("never gives %s the admin-only modules", (role) => {
    expect(resolveModulePermissions(role, everyModuleSavedAs(true))).toEqual({
      employees: false,
      payroll: false,
      settings: false,
      payslips: true,
      attendance: true,
      leave: true,
      announcements: true,
    });
  });

  it("honours a self-service module being switched off", () => {
    const permissions = resolveModulePermissions("user", [{ module: "leave", has_access: false }]);
    expect(permissions.leave).toBe(false);
    expect(permissions.payslips).toBe(true);
  });
});
