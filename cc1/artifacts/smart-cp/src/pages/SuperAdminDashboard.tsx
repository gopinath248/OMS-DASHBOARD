import { useEffect, useState } from "react";
import { ArrowRight, RefreshCw, Shield, UserCheck, UserPlus, UserRoundX, Users } from "lucide-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { apiJson } from "@/lib/api";

type DashboardStats = {
  totalAdmins: number;
  activeAdmins: number;
  inactiveAdmins: number;
  recentlyCreated: number;
};

const STAT_CARDS = [
  { key: "totalAdmins", label: "Total Admins", icon: Users },
  { key: "activeAdmins", label: "Active Admins", icon: UserCheck },
  { key: "inactiveAdmins", label: "Inactive Admins", icon: UserRoundX },
  { key: "recentlyCreated", label: "Created in 30 days", icon: UserPlus },
] as const;

export default function SuperAdminDashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadStats = async () => {
    setLoading(true);
    setError("");
    try {
      setStats(await apiJson<DashboardStats>("/superadmin/dashboard-stats"));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load Super Admin dashboard.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStats();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Shield className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold tracking-tight">Super Admin Dashboard</h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Monitor Admin accounts and access all standard Admin modules from the shared navigation.
          </p>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => void loadStats()} disabled={loading}>
            <RefreshCw className="mr-2 h-4 w-4" /> Refresh
          </Button>
          <Button asChild>
            <Link href="/admin-management">Manage Admins <ArrowRight className="ml-2 h-4 w-4" /></Link>
          </Button>
        </div>
      </div>

      {error && <p className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive" role="alert">{error}</p>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {STAT_CARDS.map(({ key, label, icon: Icon }) => (
          <Card key={key}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{label}</CardTitle>
              <Icon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {loading ? "…" : stats?.[key] ?? "—"}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Super Admin controls</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-2xl text-sm text-muted-foreground">
            Create and manage Admin accounts, change account status, reset Admin passwords, and review account audit activity.
          </p>
          <Button variant="outline" asChild>
            <Link href="/admin-management">Open Admin Management <ArrowRight className="ml-2 h-4 w-4" /></Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
