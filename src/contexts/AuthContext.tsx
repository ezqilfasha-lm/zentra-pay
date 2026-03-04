import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { User, Session } from "@supabase/supabase-js";

const MODULES = ["employees", "payroll", "payslips", "settings"] as const;
type Module = (typeof MODULES)[number];
type ModulePermissions = Record<Module, boolean>;

interface AuthContextType {
  user: User | null;
  session: Session | null;
  role: string | null;
  loading: boolean;
  modulePermissions: ModulePermissions;
  signOut: () => Promise<void>;
  refreshPermissions: () => Promise<void>;
}

const defaultPermissions: ModulePermissions = {
  employees: true,
  payroll: true,
  payslips: true,
  settings: true,
};

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  role: null,
  loading: true,
  modulePermissions: defaultPermissions,
  signOut: async () => {},
  refreshPermissions: async () => {},
});

export const useAuth = () => useContext(AuthContext);

async function fetchRoleAndPermissions(userId: string) {
  const { data: roleData } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .single();

  const role = roleData?.role ?? "user";

  // Admins always get full access
  if (role === "admin") {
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

  const loadUserData = async (userId: string) => {
    const { role, permissions } = await fetchRoleAndPermissions(userId);
    setRole(role);
    setModulePermissions(permissions);
    setLoading(false);
  };

  const refreshPermissions = async () => {
    if (user) {
      const { role, permissions } = await fetchRoleAndPermissions(user.id);
      setRole(role);
      setModulePermissions(permissions);
    }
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
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
    setRole(null);
    setModulePermissions(defaultPermissions);
  };

  return (
    <AuthContext.Provider value={{ user, session, role, loading, modulePermissions, signOut, refreshPermissions }}>
      {children}
    </AuthContext.Provider>
  );
}
