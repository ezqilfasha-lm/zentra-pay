import { describe, it, expect } from "vitest";
import {
  createMockAuthContext,
  createSuperAdminContext,
  createNormalUserContext,
} from "@/test-utils/mockAuth";
import { createModulePermissions } from "@/test-utils/testFactories";

describe("auth — role-based access logic", () => {
  describe("module permission checking", () => {
    it("admin has access to all modules by default", () => {
      const ctx = createMockAuthContext({ role: "admin" });
      expect(ctx.modulePermissions.employees).toBe(true);
      expect(ctx.modulePermissions.payroll).toBe(true);
      expect(ctx.modulePermissions.settings).toBe(true);
    });

    it("super admin has isSuperAdmin true", () => {
      const ctx = createSuperAdminContext();
      expect(ctx.isSuperAdmin).toBe(true);
      expect(ctx.role).toBe("super_admin");
      expect(ctx.companies.length).toBeGreaterThan(0);
    });

    it("normal user has restricted module access", () => {
      const ctx = createNormalUserContext();
      expect(ctx.isSuperAdmin).toBe(false);
      expect(ctx.modulePermissions.payroll).toBe(false);
      expect(ctx.modulePermissions.leave).toBe(true);
    });

    it("unauthenticated user has null fields", () => {
      const ctx = createMockAuthContext({ user: null, role: null, companyId: null });
      expect(ctx.user).toBeNull();
      expect(ctx.role).toBeNull();
    });
  });

  describe("role-based route access simulation", () => {
    function canAccessRoute(
      role: string | null,
      isSuperAdmin: boolean,
      allowedRoles?: string[],
      requiredModule?: string,
      permissions?: Record<string, boolean>
    ): boolean {
      // No user
      if (!role) return false;

      // Role-based check (super_admin bypasses all)
      if (allowedRoles && role !== "super_admin" && !allowedRoles.includes(role)) {
        return false;
      }

      // Module-based check (admins and super_admins bypass)
      if (requiredModule && role !== "admin" && role !== "super_admin") {
        if (permissions && !permissions[requiredModule]) {
          return false;
        }
      }

      return true;
    }

    it("unauthenticated user cannot access any route", () => {
      expect(canAccessRoute(null, false)).toBe(false);
    });

    it("super_admin can access all routes", () => {
      expect(canAccessRoute("super_admin", true, ["super_admin"])).toBe(true);
      expect(canAccessRoute("super_admin", true, undefined, "payroll")).toBe(true);
    });

    it("admin bypasses module checks", () => {
      expect(canAccessRoute("admin", false, undefined, "payroll", { payroll: false })).toBe(true);
    });

    it("normal user with payroll=false cannot access payroll", () => {
      expect(canAccessRoute("user", false, undefined, "payroll", { payroll: false })).toBe(false);
    });

    it("normal user with leave=true can access leave", () => {
      expect(canAccessRoute("user", false, undefined, "leave", { leave: true })).toBe(true);
    });

    it("user cannot access super_admin-only routes", () => {
      expect(canAccessRoute("user", false, ["super_admin"])).toBe(false);
    });

    it("moderator cannot access admin-only routes", () => {
      expect(canAccessRoute("moderator", false, ["admin", "super_admin"])).toBe(false);
    });

    it("admin can access admin-allowed routes", () => {
      expect(canAccessRoute("admin", false, ["admin", "super_admin"])).toBe(true);
    });
  });

  describe("dashboard widget visibility logic", () => {
    function canSeeWidget(
      module: string,
      role: string | null,
      isSuperAdmin: boolean,
      permissions: Record<string, boolean>
    ): boolean {
      const isAdmin = isSuperAdmin || role === "admin";
      if (isAdmin) return true;
      return permissions[module] ?? true;
    }

    it("admin sees all widgets", () => {
      const perms = createModulePermissions({ payroll: false });
      expect(canSeeWidget("payroll", "admin", false, perms)).toBe(true);
    });

    it("super_admin sees all widgets", () => {
      const perms = createModulePermissions({ payroll: false });
      expect(canSeeWidget("payroll", "super_admin", true, perms)).toBe(true);
    });

    it("normal user only sees permitted widgets", () => {
      const perms = createModulePermissions({ payroll: false, leave: true });
      expect(canSeeWidget("payroll", "user", false, perms)).toBe(false);
      expect(canSeeWidget("leave", "user", false, perms)).toBe(true);
      expect(canSeeWidget("employees", "user", false, perms)).toBe(true);
    });
  });
});
