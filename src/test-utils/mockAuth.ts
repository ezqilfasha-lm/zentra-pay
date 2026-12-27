import { vi } from "vitest";

export interface MockAuthContext {
  user: { id: string; email: string } | null;
  session: any;
  role: string | null;
  loading: boolean;
  passwordRecovery: boolean;
  modulePermissions: Record<string, boolean>;
  signOut: ReturnType<typeof vi.fn>;
  refreshPermissions: ReturnType<typeof vi.fn>;
  isSuperAdmin: boolean;
  companyId: string | null;
  activeCompanyId: string | null;
  setActiveCompanyId: ReturnType<typeof vi.fn>;
  companies: { id: string; name: string; registration_number: string; address: string }[];
  refreshCompanies: ReturnType<typeof vi.fn>;
}

export function createMockAuthContext(overrides: Partial<MockAuthContext> = {}): MockAuthContext {
  const defaultPermissions = {
    employees: true,
    payroll: true,
    payslips: true,
    settings: true,
    attendance: true,
    leave: true,
    announcements: true,
  };

  return {
    user: { id: "test-user-id", email: "test@example.com" },
    session: { user: { id: "test-user-id" } },
    role: "admin",
    loading: false,
    passwordRecovery: false,
    modulePermissions: defaultPermissions,
    signOut: vi.fn(),
    refreshPermissions: vi.fn(),
    isSuperAdmin: false,
    companyId: "comp-test",
    activeCompanyId: "comp-test",
    setActiveCompanyId: vi.fn(),
    companies: [],
    refreshCompanies: vi.fn(),
    ...overrides,
  };
}

export function createSuperAdminContext(overrides: Partial<MockAuthContext> = {}): MockAuthContext {
  return createMockAuthContext({
    role: "super_admin",
    isSuperAdmin: true,
    companies: [
      { id: "comp-1", name: "Company A", registration_number: "REG-A", address: "Addr A" },
      { id: "comp-2", name: "Company B", registration_number: "REG-B", address: "Addr B" },
    ],
    ...overrides,
  });
}

export function createNormalUserContext(overrides: Partial<MockAuthContext> = {}): MockAuthContext {
  return createMockAuthContext({
    role: "user",
    isSuperAdmin: false,
    modulePermissions: {
      employees: true,
      payroll: false,
      payslips: false,
      settings: false,
      attendance: false,
      leave: true,
      announcements: true,
    },
    ...overrides,
  });
}
