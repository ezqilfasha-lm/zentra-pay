import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { auth, db } from "@/integrations/supabase/client";
import { signOut as firebaseSignOut, onAuthStateChanged } from "firebase/auth";
import { doc, getDoc, collection, getDocs, query, where } from "firebase/firestore";
import type { User } from "firebase/auth";

const MODULES = ["employees", "payroll", "payslips", "settings"] as const;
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
};

const AuthContext = createContext<AuthContextType>({
  user: null,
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
  try {
    const roleDocRef = doc(db, "user_roles", userId);
    const roleDocSnap = await getDoc(roleDocRef);
    const role = roleDocSnap.exists() ? roleDocSnap.data().role : "user";

    if (role === "super_admin" || role === "admin") {
      return { role, permissions: { ...defaultPermissions } };
    }

    const permsRef = collection(db, "module_permissions");
    const q = query(permsRef, where("user_id", "==", userId));
    const permsSnap = await getDocs(q);

    const permissions = { ...defaultPermissions };
    permsSnap.forEach((doc) => {
      const data = doc.data();
      if (MODULES.includes(data.module as Module)) {
        permissions[data.module as Module] = data.has_access;
      }
    });

    return { role, permissions };
  } catch (error) {
    console.error("Error fetching role and permissions:", error);
    return { role: "user", permissions: defaultPermissions };
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [modulePermissions, setModulePermissions] = useState<ModulePermissions>(defaultPermissions);
  const [loading, setLoading] = useState(true);
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [activeCompanyId, setActiveCompanyId] = useState<string | null>(null);
  const [companies, setCompanies] = useState<Company[]>([]);

  const isSuperAdmin = role === "super_admin";

  const loadCompanies = async () => {
    try {
      const companiesRef = collection(db, "companies");
      const companiesSnap = await getDocs(companiesRef);
      const companiesList: Company[] = [];
      companiesSnap.forEach((doc) => {
        companiesList.push({ id: doc.id, ...doc.data() } as Company);
      });
      companiesList.sort((a, b) => a.name.localeCompare(b.name));
      setCompanies(companiesList);
    } catch (error) {
      console.error("Error loading companies:", error);
    }
  };

  const loadUserData = async (userId: string) => {
    try {
      const [{ role, permissions }, profileDoc] = await Promise.all([
        fetchRoleAndPermissions(userId),
        getDoc(doc(db, "profiles", userId)),
      ]);

      setRole(role);
      setModulePermissions(permissions);

      const userCompanyId = profileDoc.exists() ? profileDoc.data()?.company_id : null;
      setCompanyId(userCompanyId || null);

      const storedCompany = localStorage.getItem("zentrapay_active_company");

      if (role === "super_admin") {
        await loadCompanies();
        setActiveCompanyId(storedCompany || userCompanyId);
      } else {
        setActiveCompanyId(userCompanyId);
      }

      setLoading(false);
    } catch (error) {
      console.error("Error loading user data:", error);
      setLoading(false);
    }
  };

  const refreshPermissions = async () => {
    if (user) {
      const { role, permissions } = await fetchRoleAndPermissions(user.uid);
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
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);

      if (firebaseUser) {
        setTimeout(() => loadUserData(firebaseUser.uid), 0);
      } else {
        setRole(null);
        setModulePermissions(defaultPermissions);
        setCompanyId(null);
        setActiveCompanyId(null);
        setCompanies([]);
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const signOut = async () => {
    try {
      localStorage.removeItem("zentrapay_active_company");
      await firebaseSignOut(auth);
      setUser(null);
      setRole(null);
      setModulePermissions(defaultPermissions);
      setCompanyId(null);
      setActiveCompanyId(null);
      setCompanies([]);
    } catch (error) {
      console.error("Error signing out:", error);
    }
  };

  return (
    <AuthContext.Provider value={{
      user, role, loading, modulePermissions, signOut, refreshPermissions,
      isSuperAdmin, companyId, activeCompanyId, setActiveCompanyId: handleSetActiveCompany,
      companies, refreshCompanies,
    }}>
      {children}
    </AuthContext.Provider>
  );
}
