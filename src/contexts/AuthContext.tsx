import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
// import { supabase } from "@/integrations/supabase/client";
// import type { User, Session } from "@supabase/supabase-js";
import {
  onAuthStateChanged,
  signOut as firebaseSignOut,
  getSession,
  type FirebaseUser,
} from "@/firebase/auth";
import {
  getWhereSingle,
  getWhere,
  getAllOrdered,
  getOne,
} from "@/firebase/firestore";

const MODULES = ["employees", "payroll", "payslips", "settings", "attendance", "leave", "announcements"] as const;
type Module = (typeof MODULES)[number];
type ModulePermissions = Record<Module, boolean>;

interface Company {
  id: string;
  name: string;
  registration_number: string;
  address: string;
}

/** Adapter so components can use user.id (Firebase uses user.uid). */
export type User = FirebaseUser & { id: string };
export type Session = { user: User; access_token: string };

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
  // const { data: roleData } = await supabase
  //   .from("user_roles")
  //   .select("role")
  //   .eq("user_id", userId)
  //   .single();
  const { data: roleData } = await getWhereSingle<{ role: string }>("user_roles", "user_id", userId);
  const role = roleData?.role ?? "user";

  if (role === "super_admin" || role === "admin") {
    return { role, permissions: { ...defaultPermissions } };
  }

  // const { data: perms } = await supabase
  //   .from("module_permissions")
  //   .select("module, has_access")
  //   .eq("user_id", userId);
  const { data: perms } = await getWhere<{ module: string; has_access: boolean }>("module_permissions", "user_id", "==", userId);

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
    // const { data } = await supabase.from("companies").select("*").order("name");
    const { data } = await getAllOrdered<Company>("companies", "name");
    setCompanies(data || []);
  };

  const loadUserData = async (userId: string) => {
    // const [{ role, permissions }, profileRes] = await Promise.all([
    //   fetchRoleAndPermissions(userId),
    //   supabase.from("profiles").select("company_id").eq("id", userId).single(),
    // ]);
    const [rolePerms, profileRes] = await Promise.all([
      fetchRoleAndPermissions(userId),
      getOne<{ company_id: string | null }>("profiles", userId),
    ]);
    const { role: roleVal, permissions } = rolePerms;

    setRole(roleVal);
    setModulePermissions(permissions);

    const userCompanyId = (profileRes.data as any)?.company_id || null;
    setCompanyId(userCompanyId);

    const storedCompany = localStorage.getItem("zentrapay_active_company");

    if (roleVal === "super_admin") {
      await loadCompanies();
      setActiveCompanyId(storedCompany || userCompanyId);
    } else {
      setActiveCompanyId(userCompanyId);
    }

    setLoading(false);
  };

  const refreshPermissions = async () => {
    if (user) {
      const { role: roleVal, permissions } = await fetchRoleAndPermissions(user.id);
      setRole(roleVal);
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
    const unsubscribe = onAuthStateChanged(async (firebaseUser) => {
      if (firebaseUser) {
        const u: User = { ...firebaseUser, id: firebaseUser.uid };
        setUser(u);
        const sess = await getSession();
        setSession(sess.user && sess.access_token ? { user: { ...sess.user, id: sess.user.uid }, access_token: sess.access_token } : null);
        setTimeout(() => loadUserData(firebaseUser.uid), 0);
      } else {
        setSession(null);
        setUser(null);
        setRole(null);
        setModulePermissions(defaultPermissions);
        setCompanyId(null);
        setActiveCompanyId(null);
        setCompanies([]);
        setLoading(false);
      }
    });

    getSession().then(({ user: u, access_token }) => {
      if (u && access_token) {
        setUser({ ...u, id: u.uid });
        setSession({ user: { ...u, id: u.uid }, access_token });
        loadUserData(u.uid);
      }
    });

    return () => unsubscribe();
  }, []);

  const signOut = async () => {
    localStorage.removeItem("zentrapay_active_company");
    await firebaseSignOut();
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
