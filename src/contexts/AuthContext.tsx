import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { User, Session } from "@supabase/supabase-js";

const MODULES = ["employees", "payroll", "payslips", "settings", "attendance", "leave", "announcements"] as const;
type Module = (typeof MODULES)[number];
type ModulePermissions = Record<Module, boolean>;

interface Company {
  id: string;
  name: string;
  registration_number: string;
  address: string;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  role: string | null;
  loading: boolean;
  modulePermissions: ModulePermissions;
  signOut: () => Promise<void>;
  refreshPermissions: () => Promise<void>;
  isSuperAdmin: boolean;
  companyId: string | null;
  activeCompanyId: string | null;
  setActiveCompanyId: (id: string | null) => void;
  companies: Company[];
  refreshCompanies: () => Promise<void>;
}

const defaultPermissions: ModulePermissions = {
  employees: true,
  payroll: true,
  payslips: true,
  settings: true,
  attendance: true,
  leave: true,
  announcements: true,
};

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  role: null,
  loading: true,
  modulePermissions: defaultPermissions,
  signOut: async () => {},
  refreshPermissions: async () => {},
  isSuperAdmin: false,
  companyId: null,
  activeCompanyId: null,
  setActiveCompanyId: () => {},
  companies: [],
  refreshCompanies: async () => {},
});

export const useAuth = () => useContext(AuthContext);

async function fetchRoleAndPermissions(userId: string) {
  const { data: roleData } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .single();

  const role = roleData?.role ?? "user";

  if (role === "super_admin" || role === "admin") {
    return { role, permissions: { ...defaultPermissions } };
  }

  const { data: perms } = await supabase
    .from("module_permissions")
    .select("module, has_access")
    .eq("user_id", userId);

  const permissions = { ...defaultPermissions };
  perms?.forEach((p) => {
    if (MODULES.includes(p.module as Module)) {
      permissions[p.module as Module] = p.has_access;
    }
  });

  return { role, permissions };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [modulePermissions, setModulePermissions] = useState<ModulePermissions>(defaultPermissions);
  const [loading, setLoading] = useState(true);
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [activeCompanyId, setActiveCompanyId] = useState<string | null>(null);
  const [companies, setCompanies] = useState<Company[]>([]);

  const isSuperAdmin = role === "super_admin";

  const loadCompanies = async () => {
    const { data } = await supabase.from("companies").select("*").order("name");
    setCompanies((data as Company[]) || []);
  };

  const loadUserData = async (userId: string) => {
    const [{ role, permissions }, profileRes] = await Promise.all([
      fetchRoleAndPermissions(userId),
      supabase.from("profiles").select("company_id").eq("id", userId).single(),
    ]);

    setRole(role);
    setModulePermissions(permissions);

    const userCompanyId = (profileRes.data as any)?.company_id || null;
    setCompanyId(userCompanyId);

    // Use localStorage company (set during login) as the active company
    const storedCompany = localStorage.getItem("zentrapay_active_company");

    if (role === "super_admin") {
      await loadCompanies();
      setActiveCompanyId(storedCompany || userCompanyId);
    } else {
      // Regular users always use their own company
      setActiveCompanyId(userCompanyId);
    }

    setLoading(false);
  };

  const refreshPermissions = async () => {
    if (user) {
      const { role, permissions } = await fetchRoleAndPermissions(user.id);
      setRole(role);
      setModulePermissions(permissions);
    }
  };

  const refreshCompanies = async () => {
    await loadCompanies();
  };

  const handleSetActiveCompany = (id: string | null) => {
    setActiveCompanyId(id);
    if (id) localStorage.setItem("zentrapay_active_company", id);
    else localStorage.removeItem("zentrapay_active_company");
  };

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (_event, session) => {
        setSession(session);
        setUser(session?.user ?? null);

        if (session?.user) {
          setTimeout(() => loadUserData(session.user.id), 0);
        } else {
          setRole(null);
          setModulePermissions(defaultPermissions);
          setCompanyId(null);
          setActiveCompanyId(null);
          setCompanies([]);
          setLoading(false);
        }
      }
    );

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        loadUserData(session.user.id);
      } else {
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const signOut = async () => {
    localStorage.removeItem("zentrapay_active_company");
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
    setRole(null);
    setModulePermissions(defaultPermissions);
    setCompanyId(null);
    setActiveCompanyId(null);
    setCompanies([]);
  };

  return (
    <AuthContext.Provider value={{
      user, session, role, loading, modulePermissions, signOut, refreshPermissions,
      isSuperAdmin, companyId, activeCompanyId, setActiveCompanyId: handleSetActiveCompany,
      companies, refreshCompanies,
    }}>
      {children}
    </AuthContext.Provider>
  );
}
