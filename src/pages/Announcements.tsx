import { AppLayout } from "@/components/AppLayout";
import { useAuth } from "@/contexts/AuthContext";
import { useEffect, useState } from "react";
// import { supabase } from "@/integrations/supabase/client";
import { getWhere, insertOne, deleteOne } from "@/firebase/firestore";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Megaphone, Plus, Trash2, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";

interface Announcement {
  id: string;
  company_id: string;
  title: string;
  message: string;
  target_role: string;
  created_by: string;
  created_at: string;
  expires_at: string | null;
}

const TARGET_ROLES = [
  { value: "all", label: "All Staff" },
  { value: "admin", label: "Admins Only" },
  { value: "staff", label: "Staff Only" },
];

const Announcements = () => {
  const { user, activeCompanyId, role, isSuperAdmin } = useAuth();
  const { toast } = useToast();
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [formTitle, setFormTitle] = useState("");
  const [formMessage, setFormMessage] = useState("");
  const [formTarget, setFormTarget] = useState("all");
  const [formExpires, setFormExpires] = useState("");

  const isAdmin = isSuperAdmin || role === "admin";

  const fetchData = async () => {
    if (!activeCompanyId) return;
    setLoading(true);

    // Fetch all announcements ordered by created_at and then filter by company on the client.
    // This is more tolerant if existing documents use either company_id or companyId.
    const { data, error } = await getWhere<Announcement>(
      "announcements",
      "company_id",
      "==",
      activeCompanyId,
      { field: "created_at", asc: false }
    );

  
    // console.log("error in announcements",error);
    // console.log("activeCompanyId",activeCompanyId);
    // console.log("data in announcements",data);

    // Filter out expired announcements for display
    const now = new Date();
 
    const active = (data || []).filter((a: any) => !a.expires_at || new Date(a.expires_at) > now);
    setAnnouncements(active);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, [activeCompanyId]);

  const handleSubmit = async () => {
    if (!user || !activeCompanyId || !formTitle) return;
    setSubmitting(true);

    const { error } = await insertOne("announcements", {
      company_id: activeCompanyId,
      title: formTitle,
      message: formMessage,
      target_role: formTarget,
      created_by: user.id,
      expires_at: formExpires ? new Date(formExpires).toISOString() : null,
    } as any);

    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Announcement Created" });
      setDialogOpen(false);
      setFormTitle(""); setFormMessage(""); setFormTarget("all"); setFormExpires("");
      fetchData();
    }
    setSubmitting(false);
  };

  const handleDelete = async (id: string) => {
    const { error } = await deleteOne("announcements", id);
    if (!error) { toast({ title: "Announcement Deleted" }); fetchData(); }
  };

  const targetLabel = (t: string) => TARGET_ROLES.find((r) => r.value === t)?.label || t;

  if (loading) {
    return (
      <AppLayout title="Announcements">
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout title="Announcements">
      <div className="space-y-6 animate-fade-in">
        {/* Header */}
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Company Announcements</h2>
            <p className="text-sm text-muted-foreground">{announcements.length} active announcement{announcements.length !== 1 ? "s" : ""}</p>
          </div>
          {isAdmin && (
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button className="gap-2"><Plus className="h-4 w-4" /> New Announcement</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Create Announcement</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 mt-2">
                  <div>
                    <Label>Title</Label>
                    <Input value={formTitle} onChange={(e) => setFormTitle(e.target.value)} placeholder="Announcement title" />
                  </div>
                  <div>
                    <Label>Message</Label>
                    <Textarea value={formMessage} onChange={(e) => setFormMessage(e.target.value)} placeholder="Write your announcement..." rows={4} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Target Audience</Label>
                      <Select value={formTarget} onValueChange={setFormTarget}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {TARGET_ROLES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Expires At (optional)</Label>
                      <Input type="date" value={formExpires} onChange={(e) => setFormExpires(e.target.value)} />
                    </div>
                  </div>
                  <Button onClick={handleSubmit} disabled={submitting || !formTitle} className="w-full">
                    {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Publish Announcement"}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>

        {/* Announcement Cards */}
        {announcements.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <Megaphone className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground">No announcements yet.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
                    {announcements.map((a) => (
              <Card key={a.id} className="hover:shadow-md transition-shadow">
                <CardContent className="pt-6">
                  <div className="flex justify-between items-start gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-2">
                        <h3 className="font-semibold text-foreground">{a.title}</h3>
                        <Badge variant="secondary" className="text-[10px] capitalize">{targetLabel(a.target_role)}</Badge>
                      </div>
                      <p className="text-sm text-muted-foreground whitespace-pre-wrap">{a.message}</p>
                      <div className="flex gap-4 mt-3 text-xs text-muted-foreground">
                        <span>Posted {format(new Date(a.created_at), "dd MMM yyyy, hh:mm a")}</span>
                        {a.expires_at && <span>Expires {format(new Date(a.expires_at), "dd MMM yyyy")}</span>}
                      </div>
                    </div>
                    {isAdmin && (
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive hover:text-destructive h-8 w-8 p-0 shrink-0"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Delete Announcement</AlertDialogTitle>
                            <AlertDialogDescription>
                              Are you sure you want to delete <strong>{a.title}</strong>? This action cannot be undone.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => handleDelete(a.id)}
                              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            >
                              Delete
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
};

export default Announcements;
