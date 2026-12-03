import { useEffect, useState, type FormEvent } from "react";
import { Plus, RefreshCw, Shield, UserRoundCog } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { apiJson } from "@/lib/api";

type AdminAccount = {
  userId: string;
  fullName: string;
  email: string;
  status: "Active" | "Inactive";
  designation: string;
  phone: string;
  createdAt: string | null;
  lastLogin: string | null;
};

type AdminAuditEntry = {
  id: number;
  actorName: string;
  action: string;
  entityId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string | null;
};

type AccountForm = {
  userId: string;
  fullName: string;
  email: string;
  phone: string;
  designation: string;
  temporaryPassword: string;
};

const EMPTY_FORM: AccountForm = {
  userId: "",
  fullName: "",
  email: "",
  phone: "",
  designation: "Admin",
  temporaryPassword: "",
};

export default function AdminManagement() {
  const [admins, setAdmins] = useState<AdminAccount[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditEntry[]>([]);
  const [form, setForm] = useState<AccountForm>(EMPTY_FORM);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [passwords, setPasswords] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      const query = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : "";
      const [adminResult, auditResult] = await Promise.all([
        apiJson<{ admins: AdminAccount[] }>(`/superadmin/admins${query}`),
        apiJson<{ logs: AdminAuditEntry[] }>("/superadmin/audit-logs?limit=20"),
      ]);
      setAdmins(adminResult.admins);
      setAuditLogs(auditResult.logs);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load Admin accounts.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setEditingUserId(null);
  };

  const submitForm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      if (editingUserId) {
        await apiJson(`/superadmin/admins/${encodeURIComponent(editingUserId)}`, {
          method: "PATCH",
          body: JSON.stringify({
            fullName: form.fullName,
            email: form.email,
            phone: form.phone,
            designation: form.designation,
          }),
        });
        setNotice("Admin account updated.");
      } else {
        await apiJson("/superadmin/admins", {
          method: "POST",
          body: JSON.stringify(form),
        });
        setNotice("Admin account created. Share the temporary password through a secure channel.");
      }
      resetForm();
      await loadData();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to save the Admin account.");
    } finally {
      setSaving(false);
    }
  };

  const beginEdit = (admin: AdminAccount) => {
    setEditingUserId(admin.userId);
    setForm({
      ...EMPTY_FORM,
      fullName: admin.fullName,
      email: admin.email,
      phone: admin.phone,
      designation: admin.designation,
    });
    setNotice("");
    setError("");
  };

  const changeStatus = async (admin: AdminAccount) => {
    const status = admin.status === "Active" ? "Inactive" : "Active";
    if (!window.confirm(`${status === "Inactive" ? "Deactivate" : "Activate"} ${admin.fullName}?`)) return;
    setError("");
    setNotice("");
    try {
      await apiJson(`/superadmin/admins/${encodeURIComponent(admin.userId)}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setNotice(`Admin account ${status.toLowerCase()}.`);
      await loadData();
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : "Unable to update account status.");
    }
  };

  const resetPassword = async (admin: AdminAccount) => {
    const newPassword = passwords[admin.userId] ?? "";
    if (!newPassword) {
      setError(`Enter a new temporary password for ${admin.fullName}.`);
      return;
    }
    setError("");
    setNotice("");
    try {
      await apiJson(`/superadmin/admins/${encodeURIComponent(admin.userId)}/reset-password`, {
        method: "POST",
        body: JSON.stringify({ newPassword }),
      });
      setPasswords((current) => ({ ...current, [admin.userId]: "" }));
      setNotice(`Password reset for ${admin.fullName}. The new password was not returned by the server.`);
      await loadData();
    } catch (resetError) {
      setError(resetError instanceof Error ? resetError.message : "Unable to reset the password.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Shield className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold">Admin Management</h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">Manage Admin accounts and review account audit activity.</p>
        </div>
        <Button type="button" variant="outline" onClick={() => void loadData()} disabled={loading}>
          <RefreshCw className="mr-2 h-4 w-4" /> Refresh
        </Button>
      </div>

      {error && <p className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive" role="alert">{error}</p>}
      {notice && <p className="rounded-md border border-primary/30 bg-primary/5 p-3 text-sm" role="status">{notice}</p>}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserRoundCog className="h-5 w-5" />
            {editingUserId ? `Edit ${editingUserId}` : "Create Admin account"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={submitForm} className="grid gap-4 sm:grid-cols-2">
            {!editingUserId && (
              <div className="space-y-2">
                <Label htmlFor="admin-user-id">User ID</Label>
                <Input id="admin-user-id" autoComplete="off" required value={form.userId} onChange={(event) => setForm({ ...form, userId: event.target.value })} />
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="admin-full-name">Full name</Label>
              <Input id="admin-full-name" required value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-email">Email</Label>
              <Input id="admin-email" type="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-phone">Phone</Label>
              <Input id="admin-phone" inputMode="numeric" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-designation">Designation</Label>
              <Input id="admin-designation" value={form.designation} onChange={(event) => setForm({ ...form, designation: event.target.value })} />
            </div>
            {!editingUserId && (
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="admin-temporary-password">Temporary password</Label>
                <Input
                  id="admin-temporary-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={form.temporaryPassword}
                  onChange={(event) => setForm({ ...form, temporaryPassword: event.target.value })}
                />
                <p className="text-xs text-muted-foreground">Use at least 8 characters with uppercase, lowercase, a number, and a symbol. It will not be returned by the API.</p>
              </div>
            )}
            <div className="flex gap-2 sm:col-span-2">
              <Button type="submit" disabled={saving}>
                <Plus className="mr-2 h-4 w-4" /> {saving ? "Saving..." : editingUserId ? "Save changes" : "Create Admin"}
              </Button>
              {editingUserId && <Button type="button" variant="outline" onClick={resetForm}>Cancel edit</Button>}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <CardTitle>Admin accounts ({admins.length})</CardTitle>
          <div className="flex gap-2">
            <Input aria-label="Search Admin accounts" placeholder="Search name, ID, or email" value={search} onChange={(event) => setSearch(event.target.value)} />
            <Button type="button" variant="outline" onClick={() => void loadData()} disabled={loading}>Search</Button>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Account</TableHead><TableHead>Contact</TableHead><TableHead>Status</TableHead><TableHead>Last login</TableHead><TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {admins.map((admin) => (
                <TableRow key={admin.userId}>
                  <TableCell><div className="font-medium">{admin.fullName}</div><div className="text-xs text-muted-foreground">{admin.userId} · {admin.designation}</div></TableCell>
                  <TableCell><div>{admin.email}</div><div className="text-xs text-muted-foreground">{admin.phone || "No phone"}</div></TableCell>
                  <TableCell><Badge variant={admin.status === "Active" ? "default" : "secondary"}>{admin.status}</Badge></TableCell>
                  <TableCell>{admin.lastLogin ? new Date(admin.lastLogin).toLocaleString() : "Never"}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" variant="outline" size="sm" onClick={() => beginEdit(admin)}>Edit</Button>
                      <Button type="button" variant="outline" size="sm" onClick={() => void changeStatus(admin)}>{admin.status === "Active" ? "Deactivate" : "Activate"}</Button>
                    </div>
                    <div className="mt-2 flex gap-2">
                      <Input
                        aria-label={`New temporary password for ${admin.fullName}`}
                        type="password"
                        autoComplete="new-password"
                        placeholder="New temporary password"
                        value={passwords[admin.userId] ?? ""}
                        onChange={(event) => setPasswords((current) => ({ ...current, [admin.userId]: event.target.value }))}
                      />
                      <Button type="button" variant="outline" size="sm" onClick={() => void resetPassword(admin)}>Reset password</Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {!loading && admins.length === 0 && <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">No Admin accounts found.</TableCell></TableRow>}
            </TableBody>
          </Table>
          {loading && <p className="py-4 text-sm text-muted-foreground">Loading Admin accounts...</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Recent Admin audit activity</CardTitle></CardHeader>
        <CardContent>
          <Table>
            <TableHeader><TableRow><TableHead>Action</TableHead><TableHead>Admin account</TableHead><TableHead>Performed by</TableHead><TableHead>Date</TableHead></TableRow></TableHeader>
            <TableBody>
              {auditLogs.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell>{entry.action}</TableCell>
                  <TableCell>{entry.entityId ?? "—"}</TableCell>
                  <TableCell>{entry.actorName}</TableCell>
                  <TableCell>{entry.createdAt ? new Date(entry.createdAt).toLocaleString() : "—"}</TableCell>
                </TableRow>
              ))}
              {!loading && auditLogs.length === 0 && <TableRow><TableCell colSpan={4} className="py-8 text-center text-muted-foreground">No audit activity found.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
