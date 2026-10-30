import { useEffect, useState } from "react";
import { Upload, CalendarIcon, CheckCircle2, Pencil, Briefcase } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { useLocation } from "wouter";
import { apiJson } from "@/lib/api";

type LeaveDuration = "" | "full" | "half";

type MyLeaveRequest = {
  id: string;
  type: string;
  startDate: string;
  endDate: string;
  startTime?: string;
  endTime?: string;
  halfDay?: boolean;
  halfDayPeriod?: string;
  duration: number;
  reason: string;
  status: string;
};

const LEAVE_BALANCES: Record<string, { label: string; remaining: number; color: string; bg: string; border: string }> = {
  Casual: { label: "Casual Leave", remaining: 5, color: "text-blue-900", bg: "bg-blue-50", border: "border-blue-100" },
  Sick: { label: "Sick Leave", remaining: 3, color: "text-orange-900", bg: "bg-orange-50", border: "border-orange-100" },
  Emergency: { label: "Emergency Leave", remaining: 2, color: "text-purple-900", bg: "bg-purple-50", border: "border-purple-100" },
  Personal: { label: "Personal Leave", remaining: 4, color: "text-green-900", bg: "bg-green-50", border: "border-green-100" },
};

export default function ApplyLeave() {
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [savedRequest, setSavedRequest] = useState<{ id: string; status: string } | null>(null);
  const [myRequests, setMyRequests] = useState<MyLeaveRequest[]>([]);
  const [editingRequest, setEditingRequest] = useState<MyLeaveRequest | null>(null);
  const [onDutyForm, setOnDutyForm] = useState({ date: "", reason: "", supportingDocument: "" });
  const [submittingOnDuty, setSubmittingOnDuty] = useState(false);
  const [form, setForm] = useState({
    type: "",
    startDate: "",
    endDate: "",
    startTime: "09:00",
    endTime: "18:00",
    halfDay: false,
    halfDayPeriod: "",
    leaveDuration: "" as LeaveDuration,
    reason: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const isSameDate = !!form.startDate && !!form.endDate && form.startDate === form.endDate;
  const resetForm = () => {
    setEditingRequest(null);
    setForm({ type: "", startDate: "", endDate: "", startTime: "09:00", endTime: "18:00", halfDay: false, halfDayPeriod: "", leaveDuration: "", reason: "" });
    setErrors({});
  };

  const loadMyRequests = async () => {
    setLoadingRequests(true);
    try {
      const payload = await apiJson<{ leaveRequests: MyLeaveRequest[] }>("/leave-requests?scope=mine");
      setMyRequests(payload.leaveRequests);
    } catch {
      // Leave form remains usable even if history cannot be loaded.
    } finally {
      setLoadingRequests(false);
    }
  };

  useEffect(() => {
    loadMyRequests();
  }, []);

  const validate = () => {
    const e: Record<string, string> = {};
    if (!form.type) e.type = "Please select a leave type.";
    if (!form.startDate) e.startDate = "Start date is required.";
    if (!form.endDate) e.endDate = "End date is required.";
    if (form.startDate && form.endDate && form.endDate < form.startDate)
      e.endDate = "End date must be after start date.";
    if (form.startDate && form.endDate && form.startDate === form.endDate) {
      if (!form.leaveDuration) e.leaveDuration = "Please select Full Day or Half Day.";
      const startMinutes = new Date(`2000-01-01T${form.startTime || "09:00"}:00`).getTime();
      const endMinutes = new Date(`2000-01-01T${form.endTime || "18:00"}:00`).getTime();
      if (Number.isFinite(startMinutes) && Number.isFinite(endMinutes) && endMinutes < startMinutes) {
        e.endTime = "End time must be after start time on the same day.";
      }
    }
    if (!form.reason.trim()) e.reason = "Please provide a reason.";
    else if (form.reason.trim().length < 15) e.reason = "Reason must be at least 15 characters.";
    return e;
  };

  const getLeaveDuration = () => {
    if (!form.startDate || !form.endDate) return 0;
    if (form.startDate === form.endDate) {
      if (form.leaveDuration === "full") return 1;
      if (form.leaveDuration === "half") return 0.5;
      return 0;
    }
    const start = new Date(`${form.startDate}T${form.startTime || "09:00"}:00`);
    const end = new Date(`${form.endDate}T${form.endTime || "18:00"}:00`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return 0;
    return Number(Math.max(0.5, (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)).toFixed(2));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }
    setErrors({});
    setIsSubmitting(true);

    try {
      const duration = getLeaveDuration();
      const halfDay = isSameDate && form.leaveDuration === "half";
      const requestBody = {
        type: form.type,
        startDate: form.startDate,
        endDate: form.endDate,
        startTime: form.startTime,
        endTime: form.endTime,
        halfDay,
        halfDayPeriod: isSameDate ? (halfDay ? "Half Day" : "Full Day") : "",
        duration,
        leaveDays: duration,
        reason: form.reason.trim(),
      };
      const payload = await apiJson<{ leaveRequest: MyLeaveRequest }>(editingRequest ? `/leave-requests/${encodeURIComponent(editingRequest.id)}` : "/leave-requests", {
        method: editingRequest ? "PATCH" : "POST",
        body: JSON.stringify({
          ...requestBody,
        }),
      });
      setSavedRequest(payload.leaveRequest);
      setMyRequests(prev => {
        const withoutCurrent = prev.filter(request => request.id !== payload.leaveRequest.id);
        return [payload.leaveRequest, ...withoutCurrent];
      });
      setSubmitted(true);
      toast({
        title: editingRequest ? "Leave Request Updated" : "Leave Request Submitted",
        description: editingRequest ? "Your pending leave request has been updated." : "Your request has been sent to your manager for approval.",
      });
    } catch (error) {
      toast({
        title: "Unable to Submit Leave",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const startEdit = (request: MyLeaveRequest) => {
    if (request.status !== "Pending") return;
    const singleDate = request.startDate === request.endDate;
    const halfDay = Boolean(request.halfDay || request.duration === 0.5);
    setEditingRequest(request);
    setSubmitted(false);
    setErrors({});
    setForm({
      type: request.type.replace(/\s+Leave$/i, ""),
      startDate: request.startDate,
      endDate: request.endDate,
      startTime: request.startTime || "09:00",
      endTime: request.endTime || "18:00",
      halfDay,
      halfDayPeriod: singleDate ? (halfDay ? "Half Day" : "Full Day") : "",
      leaveDuration: singleDate ? (halfDay ? "half" : "full") : "",
      reason: request.reason,
    });
  };

  const submitOnDuty = async () => {
    if (!onDutyForm.date || onDutyForm.reason.trim().length < 10) {
      toast({ title: "On-duty details required", description: "Select a date and enter a reason of at least 10 characters.", variant: "destructive" });
      return;
    }

    setSubmittingOnDuty(true);
    try {
      await apiJson<{ record: unknown }>("/attendance/on-duty", {
        method: "POST",
        body: JSON.stringify({
          date: onDutyForm.date,
          reason: onDutyForm.reason.trim(),
          supportingDocument: onDutyForm.supportingDocument.trim(),
        }),
      });
      setOnDutyForm({ date: "", reason: "", supportingDocument: "" });
      toast({ title: "On Duty Request Submitted", description: "Your request has been saved for attendance review." });
    } catch (error) {
      toast({
        title: "Unable to Submit On Duty",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setSubmittingOnDuty(false);
    }
  };

  if (submitted) {
    return (
      <div className="max-w-2xl mx-auto space-y-6 pb-10">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Apply for Leave</h1>
        </div>
        <Card className="border-green-200 bg-green-50">
          <CardContent className="pt-10 pb-10 flex flex-col items-center text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center">
              <CheckCircle2 className="text-green-600 h-9 w-9" />
            </div>
            <h2 className="text-2xl font-bold text-green-900">Request Submitted!</h2>
            <p className="text-green-700 max-w-sm">
              Your <strong>{form.type}</strong> leave request from{" "}
              <strong>{form.startDate}</strong> to <strong>{form.endDate}</strong> has been submitted and is pending approval.
            </p>
            {savedRequest && (
              <p className="text-xs text-green-700">Request #{savedRequest.id} is currently {savedRequest.status}.</p>
            )}
            <p className="text-sm text-green-600">Your manager will review your request shortly. You'll be notified once a decision is made.</p>
            <div className="flex gap-3 pt-2">
              <Button variant="outline" onClick={() => { setSubmitted(false); resetForm(); }}>
                Submit Another
              </Button>
              <Button onClick={() => setLocation("/intern/dashboard")}>
                Back to Dashboard
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6 pb-10">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{editingRequest ? "Edit Leave Request" : "Apply for Leave"}</h1>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {Object.entries(LEAVE_BALANCES).map(([key, info]) => (
          <div
            key={key}
            className={`${info.bg} border ${info.border} ${info.color} rounded-lg p-3 text-center cursor-pointer transition-all hover:shadow-sm ${form.type === key ? "ring-2 ring-primary" : ""}`}
            onClick={() => setForm(f => ({ ...f, type: key }))}
          >
            <p className="text-xs font-medium mb-1">{info.label}</p>
            <p className="text-xl font-bold">{info.remaining} <span className="text-xs font-normal opacity-70">left</span></p>
          </div>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Pending Leave Requests</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {loadingRequests ? (
            <p className="text-sm text-muted-foreground">Loading your requests...</p>
          ) : myRequests.filter(request => request.status === "Pending").length === 0 ? (
            <p className="text-sm text-muted-foreground">No pending leave requests available to edit.</p>
          ) : (
            myRequests.filter(request => request.status === "Pending").map(request => (
              <div key={request.id} className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="font-medium text-sm">{request.type.replace(/\s+Leave$/i, "")} Leave</p>
                  <p className="text-xs text-muted-foreground">
                    {request.startDate} to {request.endDate} · {request.duration} day{request.duration === 1 ? "" : "s"}
                  </p>
                  <p className="mt-1 truncate text-xs text-muted-foreground">{request.reason}</p>
                </div>
                <Button type="button" variant="outline" size="sm" className="gap-2" onClick={() => startEdit(request)}>
                  <Pencil size={14} /> Edit
                </Button>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base"><Briefcase size={17} /> On Duty Request</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Date <span className="text-destructive">*</span></Label>
              <Input
                type="date"
                value={onDutyForm.date}
                onChange={event => setOnDutyForm(prev => ({ ...prev, date: event.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Supporting Document URL</Label>
              <Input
                placeholder="Optional document link"
                value={onDutyForm.supportingDocument}
                onChange={event => setOnDutyForm(prev => ({ ...prev, supportingDocument: event.target.value }))}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Reason <span className="text-destructive">*</span></Label>
            <Textarea
              placeholder="Explain the official duty, location, or client/site visit."
              value={onDutyForm.reason}
              onChange={event => setOnDutyForm(prev => ({ ...prev, reason: event.target.value }))}
            />
          </div>
          <Button type="button" onClick={submitOnDuty} disabled={submittingOnDuty}>
            {submittingOnDuty ? "Submitting..." : "Submit On Duty Request"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <form onSubmit={handleSubmit} noValidate>
          <CardHeader>
            <CardTitle>{editingRequest ? `Editing Request #${editingRequest.id}` : "Leave Application Form"}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="type">Leave Type *</Label>
              <Select value={form.type} onValueChange={v => { setForm(f => ({ ...f, type: v })); setErrors(e => ({ ...e, type: "" })); }}>
                <SelectTrigger id="type" className={errors.type ? "border-destructive" : ""}>
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Casual">Casual Leave</SelectItem>
                  <SelectItem value="Sick">Sick Leave</SelectItem>
                  <SelectItem value="Emergency">Emergency Leave</SelectItem>
                  <SelectItem value="Personal">Personal Leave</SelectItem>
                </SelectContent>
              </Select>
              {errors.type && <p className="text-xs text-destructive">{errors.type}</p>}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="start">Start Date *</Label>
                <div className="relative">
                  <CalendarIcon className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground pointer-events-none" />
                  <Input
                    type="date"
                    id="start"
                    className={`pl-10 ${errors.startDate ? "border-destructive" : ""}`}
                    value={form.startDate}
                    onChange={e => {
                      const startDate = e.target.value;
                      setForm(f => {
                        const sameDate = startDate && f.endDate && startDate === f.endDate;
                        return { ...f, startDate, ...(sameDate ? {} : { halfDay: false, halfDayPeriod: "", leaveDuration: "" as LeaveDuration }) };
                      });
                      setErrors(ev => ({ ...ev, startDate: "", leaveDuration: "" }));
                    }}
                    min={new Date().toISOString().split("T")[0]}
                  />
                </div>
                {errors.startDate && <p className="text-xs text-destructive">{errors.startDate}</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="end">End Date *</Label>
                <div className="relative">
                  <CalendarIcon className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground pointer-events-none" />
                  <Input
                    type="date"
                    id="end"
                    className={`pl-10 ${errors.endDate ? "border-destructive" : ""}`}
                    value={form.endDate}
                    onChange={e => {
                      const endDate = e.target.value;
                      setForm(f => {
                        const sameDate = f.startDate && endDate && f.startDate === endDate;
                        return { ...f, endDate, ...(sameDate ? {} : { halfDay: false, halfDayPeriod: "", leaveDuration: "" as LeaveDuration }) };
                      });
                      setErrors(ev => ({ ...ev, endDate: "", leaveDuration: "" }));
                    }}
                    min={form.startDate || new Date().toISOString().split("T")[0]}
                  />
                </div>
                {errors.endDate && <p className="text-xs text-destructive">{errors.endDate}</p>}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="startTime">Start Time</Label>
                <Input type="time" id="startTime" value={form.startTime} onChange={e => setForm(f => ({ ...f, startTime: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="endTime">End Time</Label>
                <Input type="time" id="endTime" value={form.endTime} onChange={e => setForm(f => ({ ...f, endTime: e.target.value }))} className={errors.endTime ? "border-destructive" : ""} />
                {errors.endTime && <p className="text-xs text-destructive">{errors.endTime}</p>}
              </div>
            </div>

            {isSameDate && (
              <div className="space-y-2">
                <Label>Leave Duration <span className="text-destructive">*</span></Label>
                <div className="flex flex-wrap gap-4 rounded-lg border bg-muted/20 px-4 py-3">
                  {[
                    { label: "Full Day", value: "full" as LeaveDuration },
                    { label: "Half Day", value: "half" as LeaveDuration },
                  ].map((option) => (
                    <label key={option.value} className="flex items-center gap-2 text-sm cursor-pointer">
                      <input
                        type="radio"
                        name="leaveDuration"
                        checked={form.leaveDuration === option.value}
                        onChange={() => {
                          setForm(f => ({
                            ...f,
                            leaveDuration: option.value,
                            halfDay: option.value === "half",
                            halfDayPeriod: option.value === "half" ? "Half Day" : "Full Day",
                          }));
                          setErrors(ev => ({ ...ev, leaveDuration: "" }));
                        }}
                      />
                      {option.label}
                    </label>
                  ))}
                </div>
                {errors.leaveDuration && <p className="text-xs text-destructive">{errors.leaveDuration}</p>}
              </div>
            )}

            {form.startDate && form.endDate && form.endDate >= form.startDate && (
              <div className="bg-muted/50 border rounded-lg px-4 py-3 text-sm text-muted-foreground">
                Duration: <span className="font-semibold text-foreground">
                  {getLeaveDuration()} day{getLeaveDuration() === 1 ? "" : "s"}
                </span>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="reason">Reason *</Label>
              <Textarea
                id="reason"
                placeholder="Please provide a detailed reason for your leave request (minimum 15 characters)..."
                className={`min-h-[110px] resize-none ${errors.reason ? "border-destructive" : ""}`}
                value={form.reason}
                onChange={e => { setForm(f => ({ ...f, reason: e.target.value })); setErrors(ev => ({ ...ev, reason: "" })); }}
              />
              <div className="flex justify-between">
                {errors.reason ? (
                  <p className="text-xs text-destructive">{errors.reason}</p>
                ) : (
                  <span />
                )}
                <p className="text-xs text-muted-foreground ml-auto">{form.reason.length} chars</p>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="attachment">Supporting Document (Optional)</Label>
              <label
                htmlFor="attachment"
                className="border-2 border-dashed rounded-lg p-5 flex flex-col items-center justify-center text-center cursor-pointer hover:bg-muted/50 transition-colors block"
              >
                <Upload className="h-7 w-7 text-muted-foreground mb-2" />
                <p className="text-sm font-medium">Click to upload or drag and drop</p>
                <p className="text-xs text-muted-foreground mt-1">SVG, PNG, JPG or PDF (max. 2MB)</p>
                <Input type="file" id="attachment" className="hidden" accept=".svg,.png,.jpg,.jpeg,.pdf" />
              </label>
            </div>
          </CardContent>
          <CardFooter className="flex justify-between border-t p-6 bg-muted/20">
            <Button variant="outline" type="button" onClick={() => editingRequest ? resetForm() : setLocation("/intern/dashboard")}>
              {editingRequest ? "Cancel Edit" : "Cancel"}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? (editingRequest ? "Saving..." : "Submitting...") : (editingRequest ? "Save Changes" : "Submit Application")}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
