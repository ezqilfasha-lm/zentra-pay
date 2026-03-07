import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { auth, db } from "@/integrations/supabase/client";
import { signInWithEmailAndPassword, signOut } from "firebase/auth";
import { collection, getDocs, query, where, orderBy } from "firebase/firestore";
import { getDoc, doc } from "firebase/firestore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import zentraPayLogo from "@/assets/zentrapay-logo.png";
import { Building2 } from "lucide-react";

interface Company {
  id: string;
  name: string;
}

export default function Login() {
  const [loading, setLoading] = useState(false);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>("");
  const [loadingCompanies, setLoadingCompanies] = useState(true);
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    const loadCompanies = async () => {
      try {
        const q = query(collection(db, "companies"), orderBy("name"));
        const snapshot = await getDocs(q);
        const companiesList: Company[] = [];
        snapshot.forEach((doc) => {
          companiesList.push({ id: doc.id, name: doc.data().name });
        });
        setCompanies(companiesList);
      } catch (error) {
        console.error("Error loading companies:", error);
      }
      setLoadingCompanies(false);
    };

    loadCompanies();
  }, []);

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!selectedCompanyId) {
      toast({ title: "Select a company", description: "Please select a company before signing in.", variant: "destructive" });
      return;
    }

    setLoading(true);
    const formData = new FormData(e.currentTarget);
    const email = formData.get("email") as string;
    const password = formData.get("password") as string;

    try {
      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      const userId = userCredential.user.uid;

      // Verify user belongs to the selected company (super_admins bypass)
      const [roleSnap, profileSnap] = await Promise.all([
        getDoc(doc(db, "user_roles", userId)),
        getDoc(doc(db, "profiles", userId)),
      ]);

      const userRole = roleSnap.exists() ? roleSnap.data()?.role : "user";
      const userCompanyId = profileSnap.exists() ? profileSnap.data()?.company_id : null;

      if (userRole === "super_admin") {
        // Super admin can log into any company — store the selected one
        localStorage.setItem("zentrapay_active_company", selectedCompanyId);
        setLoading(false);
        navigate("/");
        return;
      }

      if (userCompanyId !== selectedCompanyId) {
        await signOut(auth);
        setLoading(false);
        toast({
          title: "Access denied",
          description: "Your account is not associated with the selected company.",
          variant: "destructive",
        });
        return;
      }

      localStorage.setItem("zentrapay_active_company", selectedCompanyId);
      setLoading(false);
      navigate("/");
    } catch (error: any) {
      setLoading(false);
      toast({ title: "Login failed", description: error.message || "Authentication failed", variant: "destructive" });
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <img src={zentraPayLogo} alt="ZentraPay" className="mx-auto mb-3 h-14 w-14 rounded-xl object-cover" />
          <CardTitle className="text-2xl font-bold">ZentraPay</CardTitle>
          <CardDescription>The Infrastructure Behind Every Payday</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="company">Company</Label>
              <Select value={selectedCompanyId} onValueChange={setSelectedCompanyId}>
                <SelectTrigger id="company" className="w-full">
                  <Building2 className="h-4 w-4 mr-2 text-muted-foreground" />
                  <SelectValue placeholder={loadingCompanies ? "Loading companies..." : "Select your company"} />
                </SelectTrigger>
                <SelectContent>
                  {companies.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="login-email">Email</Label>
              <Input id="login-email" name="email" type="email" required placeholder="you@company.com" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="login-password">Password</Label>
              <Input id="login-password" name="password" type="password" required placeholder="••••••••" />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Signing in..." : "Sign In"}
            </Button>
          </form>
        </CardContent>
      </Card>
      <p className="mt-6 text-xs text-muted-foreground">
        Developed by <span className="font-semibold text-foreground/70">Fashatron Solutions</span>
      </p>
    </div>
  );
}
