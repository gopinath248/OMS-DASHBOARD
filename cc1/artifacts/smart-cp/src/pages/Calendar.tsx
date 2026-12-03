import { useState, useEffect } from "react";
import {
  ChevronLeft, ChevronRight, Plus, X, Clock, MapPin, Edit2, Trash2,
  CalendarDays, List, LayoutGrid, Calendar as CalendarIcon, Repeat,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { events as initialMockEvents, students, staff } from "@/data/mockData";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { getAuthSession } from "@/lib/auth";
import { apiJson } from "@/lib/api";

type CalendarEvent = {
  id: string; date: string; title: string; type: string;
  description?: string; time?: string; session?: string;
  priority?: string; assignedMembers?: string[]; location?: string;
  meetingLink?: string; meetingId?: string;
  endTime?: string; projectId?: string; projectName?: string; sprintId?: string; sprintName?: string;
  seriesId?: string; isRecurring?: boolean; seriesStartDate?: string; seriesEndDate?: string;
  recurrenceFrequency?: RecurrenceFrequency; recurrenceDays?: number[];
};

type RecurrenceFrequency = "NONE" | "WEEKDAYS" | "CUSTOM";

type EventForm = {
  title: string; description: string; date: string; time: string;
  session: string; priority: string; assignedMembers: string[]; location: string; type: string;
  meetingLink: string; meetingId: string;
  endDate: string; endTime: string; recurrenceFrequency: RecurrenceFrequency; recurrenceDays: number[];
  projectId: string; sprintId: string;
};

type ViewMode = "month" | "week" | "day" | "agenda";
type SeriesScope = "event" | "series";
type ProjectOption = {
  id: string;
  name: string;
  members?: Array<{ userId: string; name: string; appRole: string }>;
};
type SprintTask = { assigned_to?: string; assigned_name?: string; assigned_role?: string };
type SprintOption = {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  tasks?: SprintTask[];
};

const EMPTY_FORM: EventForm = {
  title: "", description: "", date: "", time: "",
  session: "", priority: "Medium", assignedMembers: [], location: "", type: "Meeting",
  meetingLink: "", meetingId: "",
  endDate: "", endTime: "", recurrenceFrequency: "NONE", recurrenceDays: [1, 2, 3, 4, 5],
  projectId: "", sprintId: "",
};

const EVENT_TYPES = ["Deadline", "Meeting", "Leave", "Event", "Sprint", "Sprint Meeting", "Task"];
const PRIORITIES  = ["Critical", "High", "Medium", "Low"];
const SESSIONS    = ["Forenoon", "Afternoon"];
const WEEKDAYS = [
  { day: 0, label: "Sun" }, { day: 1, label: "Mon" }, { day: 2, label: "Tue" },
  { day: 3, label: "Wed" }, { day: 4, label: "Thu" }, { day: 5, label: "Fri" }, { day: 6, label: "Sat" },
];

function sessionFromTime(time: string) {
  if (!time) return "";
  const hour = Number(time.split(":")[0]);
  if (Number.isNaN(hour)) return "";
  return hour < 12 ? "Forenoon" : "Afternoon";
}

const EVENT_COLORS: Record<string, string> = {
  Deadline: "bg-red-100 text-red-700 border-red-200",
  Meeting:  "bg-purple-100 text-purple-700 border-purple-200",
  Leave:    "bg-yellow-100 text-yellow-700 border-yellow-200",
  Event:    "bg-green-100 text-green-700 border-green-200",
  Holiday:  "bg-rose-100 text-rose-700 border-rose-200",
  Sprint:   "bg-blue-100 text-blue-700 border-blue-200",
  "Sprint Meeting": "bg-indigo-100 text-indigo-800 border-indigo-300",
  Task:     "bg-sky-100 text-sky-700 border-sky-200",
};

const DOT_COLORS: Record<string, string> = {
  Deadline: "bg-red-500", Meeting: "bg-purple-500",
  Leave: "bg-yellow-500", Event: "bg-green-500", Sprint: "bg-blue-500", "Sprint Meeting": "bg-indigo-600", Task: "bg-sky-500",
  Holiday: "bg-rose-500",
};

function eventTypeKey(type: string) {
  return EVENT_TYPES.find(item => item.toLowerCase() === type.toLowerCase()) ?? type;
}

const MONTH_NAMES = [
  "January","February","March","April","May","June",
  "July","August","September","October","November","December"
];
const DAY_NAMES = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];

function localDateString(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function sprintEmployeeNames(sprint?: SprintOption) {
  return [...new Set((sprint?.tasks ?? []).flatMap(task =>
    task.assigned_role?.toUpperCase() === "EMPLOYEE" && task.assigned_name ? [task.assigned_name] : []
  ))];
}

const ALL_MEMBERS = [
  ...students.map(s => ({ id: s.id, name: s.name, role: "Intern" as const })),
  ...staff.map(s => ({ id: s.id, name: s.name, role: "Resource" as const })),
];

// ── Member Multi-Select ───────────────────────────────────────────────────
function MemberMultiSelect({ selected, onChange, allowedMembers }: {
  selected: string[];
  onChange: (v: string[]) => void;
  allowedMembers?: string[];
}) {
  const [search, setSearch] = useState("");
  const [memberList, setMemberList] = useState<Array<{ id: string; name: string; role: "Resource" | "Intern" }>>(ALL_MEMBERS);

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([
      fetch("/api/employees", { headers: { Authorization: `Bearer ${getAuthSession()?.token}` } }).then(r => r.json()),
      fetch("/api/interns", { headers: { Authorization: `Bearer ${getAuthSession()?.token}` } }).then(r => r.json()),
    ]).then(([empRes, intRes]) => {
      if (cancelled) return;
      const members: Array<{ id: string; name: string; role: "Resource" | "Intern" }> = [];
      if (empRes.status === "fulfilled" && Array.isArray(empRes.value?.employees)) {
        empRes.value.employees.forEach((e: { id: string; name: string }) => {
          members.push({ id: e.id, name: e.name, role: "Resource" });
        });
      }
      if (intRes.status === "fulfilled" && Array.isArray(intRes.value?.interns)) {
        intRes.value.interns.forEach((i: { id: string; name: string }) => {
          members.push({ id: i.id, name: i.name, role: "Intern" });
        });
      }
      if (members.length > 0) {
        setMemberList(members);
      }
    });
    return () => { cancelled = true; };
  }, []);

  const filtered = memberList.filter(m =>
    (!allowedMembers || allowedMembers.includes(m.name)) &&
    m.name.toLowerCase().includes(search.toLowerCase())
  );
  const toggle = (name: string) =>
    onChange(selected.includes(name) ? selected.filter(n => n !== name) : [...selected, name]);

  return (
    <div className="space-y-2">
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {selected.map(name => (
            <span key={name} className="inline-flex items-center gap-1 bg-primary/10 text-primary text-xs px-2 py-0.5 rounded-full">
              {name}
              <button type="button" onClick={() => onChange(selected.filter(n => n !== name))} className="hover:text-primary/60"><X size={9} /></button>
            </span>
          ))}
        </div>
      )}
      {selected.length === 0 && <p className="text-xs text-muted-foreground">No members selected yet.</p>}
      <div className="border rounded-md overflow-hidden">
        <div className="px-2 py-1.5 border-b bg-muted/30">
          <input className="w-full text-sm bg-transparent outline-none placeholder:text-muted-foreground" placeholder="Search members…" value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <div className="max-h-36 overflow-y-auto">
          {memberList.length === 0 ? (
            <div className="p-3 text-center text-xs text-muted-foreground">No members are available to assign.</div>
          ) : filtered.length === 0 ? (
            <div className="p-3 text-center text-xs text-muted-foreground">No matching members found</div>
          ) : (
            filtered.map(m => (
              <div key={m.id} className={cn("flex items-center gap-2.5 px-3 py-2 cursor-pointer hover:bg-muted/40 text-sm transition-colors", selected.includes(m.name) && "bg-primary/5")} onClick={() => toggle(m.name)}>
                <div className={cn("w-4 h-4 rounded border-2 flex items-center justify-center flex-shrink-0 transition-colors", selected.includes(m.name) ? "bg-primary border-primary" : "border-gray-300")}>
                  {selected.includes(m.name) && <span className="text-white text-[9px] font-bold leading-none">✓</span>}
                </div>
                <span className="flex-1 font-medium">{m.name}</span>
                <span className={cn("text-[10px] px-1.5 py-0.5 rounded", m.role === "Resource" ? "bg-indigo-100 text-indigo-600" : "bg-green-100 text-green-600")}>{m.role}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// ── Add / Edit Dialog ─────────────────────────────────────────────────────
function AddEventDialog({ open, onClose, onSave, editingEvent, prefilledDate, scope }: {
  open: boolean; onClose: () => void; onSave: (form: EventForm) => Promise<boolean>;
  editingEvent: CalendarEvent | null; prefilledDate?: string; scope: SeriesScope;
}) {
  const [form, setForm] = useState<EventForm>(EMPTY_FORM);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [sprints, setSprints] = useState<SprintOption[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (open) {
      setIsSaving(false);
      setForm(editingEvent ? {
        ...EMPTY_FORM,
        title: editingEvent.title,
        description: editingEvent.description ?? "",
        date: scope === "series" ? editingEvent.seriesStartDate || editingEvent.date : editingEvent.date,
        endDate: scope === "series" ? editingEvent.seriesEndDate || editingEvent.date : editingEvent.date,
        time: editingEvent.time ?? "",
        endTime: editingEvent.endTime ?? "",
        session: editingEvent.session ?? sessionFromTime(editingEvent.time ?? ""),
        priority: editingEvent.priority ?? "Medium",
        assignedMembers: editingEvent.assignedMembers ?? [],
        location: editingEvent.location ?? "",
        type: editingEvent.type,
        meetingLink: editingEvent.meetingLink ?? "",
        meetingId: editingEvent.meetingId ?? "",
        recurrenceFrequency: scope === "series" ? editingEvent.recurrenceFrequency ?? "WEEKDAYS" : "NONE",
        recurrenceDays: scope === "series" ? editingEvent.recurrenceDays ?? [1, 2, 3, 4, 5] : [],
        projectId: editingEvent.projectId ?? "",
        sprintId: editingEvent.sprintId ?? "",
      } : { ...EMPTY_FORM, date: prefilledDate ?? "", endDate: prefilledDate ?? "" });
      apiJson<{ projects: ProjectOption[] }>("/projects")
        .then(payload => setProjects(payload.projects))
        .catch(error => toast({ title: "Unable to load projects", description: error instanceof Error ? error.message : "Try again.", variant: "destructive" }));
    }
  }, [open, editingEvent, prefilledDate, scope, toast]);

  useEffect(() => {
    if (!open || !form.projectId) {
      setSprints([]);
      return;
    }
    let cancelled = false;
    apiJson<{ sprints: SprintOption[] }>(`/projects/${encodeURIComponent(form.projectId)}/sprints`)
      .then(payload => { if (!cancelled) setSprints(payload.sprints); })
      .catch(error => {
        if (!cancelled) {
          setSprints([]);
          toast({ title: "Unable to load sprints", description: error instanceof Error ? error.message : "Try again.", variant: "destructive" });
        }
      });
    return () => { cancelled = true; };
  }, [open, form.projectId, toast]);

  const selectedSprint = sprints.find(sprint => sprint.id === form.sprintId);
  const allowedSprintParticipants = sprintEmployeeNames(selectedSprint);

  const handleSave = async () => {
    if (!form.title.trim()) { toast({ title: "Title is required", variant: "destructive" }); return; }
    if (!form.date) { toast({ title: "Date is required", variant: "destructive" }); return; }
    if (!form.time) { toast({ title: "Time is required", variant: "destructive" }); return; }
    if (!form.endDate || form.endDate < form.date) { toast({ title: "End date cannot be earlier than start date", variant: "destructive" }); return; }
    if (!form.endTime || form.endTime <= form.time) { toast({ title: "End time must be after start time", variant: "destructive" }); return; }
    if (form.type === "Sprint Meeting" && (!form.projectId || !form.sprintId)) {
      toast({ title: "Select a project and sprint", variant: "destructive" });
      return;
    }
    setIsSaving(true);
    try {
      const saved = await onSave(form);
      if (saved) onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const handleTimeChange = (time: string) => {
    setForm(f => ({ ...f, time, session: sessionFromTime(time) || f.session }));
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Plus size={18} />{editingEvent ? "Edit Meeting" : "Add New Meeting"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label>Meeting Title <span className="text-destructive">*</span></Label>
            <Input placeholder="e.g. Team Standup" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Meeting Type</Label>
              <Select value={form.type} onValueChange={value => setForm(current => ({
                ...current,
                type: value,
                title: value === "Sprint Meeting" && !current.title ? "Sprint Standup Meeting" : current.title,
                description: value === "Sprint Meeting" && !current.description ? "Daily sprint progress discussion" : current.description,
                time: value === "Sprint Meeting" && !current.time ? "10:00" : current.time,
                endTime: value === "Sprint Meeting" && !current.endTime ? "10:15" : current.endTime,
                recurrenceFrequency: value === "Sprint Meeting" ? "WEEKDAYS" : "NONE",
              }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{EVENT_TYPES.map(type => <SelectItem key={type} value={type}>{type}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Priority</Label>
              <Select value={form.priority} onValueChange={value => setForm(f => ({ ...f, priority: value }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{PRIORITIES.map(priority => <SelectItem key={priority} value={priority}>{priority}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label>Start Date <span className="text-destructive">*</span></Label><Input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value, endDate: f.endDate < e.target.value ? e.target.value : f.endDate }))} /></div>
            <div className="space-y-1.5"><Label>End Date <span className="text-destructive">*</span></Label><Input type="date" min={form.date} value={form.endDate} onChange={e => setForm(f => ({ ...f, endDate: e.target.value }))} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Start Time <span className="text-destructive">*</span></Label>
              <div className="relative">
                <Input type="time" className="pr-10" value={form.time} onChange={e => handleTimeChange(e.target.value)} />
                <Clock size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>End Time <span className="text-destructive">*</span></Label>
              <Input type="time" value={form.endTime} onChange={e => setForm(f => ({ ...f, endTime: e.target.value }))} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Session <span className="text-destructive">*</span></Label>
              <Select value={form.session} onValueChange={v => setForm(f => ({ ...f, session: v }))}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>{SESSIONS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
              <p className="text-[10px] text-muted-foreground">Auto-selected from time.</p>
            </div>
          </div>
          {form.type === "Sprint Meeting" && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Project <span className="text-destructive">*</span></Label>
                  <Select value={form.projectId} onValueChange={value => setForm(current => ({ ...current, projectId: value, sprintId: "", assignedMembers: [] }))}>
                    <SelectTrigger><SelectValue placeholder="Select project" /></SelectTrigger>
                    <SelectContent>{projects.map(project => <SelectItem key={project.id} value={project.id}>{project.name}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Sprint <span className="text-destructive">*</span></Label>
                  <Select value={form.sprintId} onValueChange={value => {
                    const sprint = sprints.find(item => item.id === value);
                    const assignedNames = sprintEmployeeNames(sprint);
                    setForm(current => ({
                      ...current,
                      sprintId: value,
                      date: sprint?.startDate || current.date,
                      endDate: sprint?.endDate || current.endDate,
                      assignedMembers: assignedNames,
                    }));
                  }} disabled={!form.projectId}>
                    <SelectTrigger><SelectValue placeholder={form.projectId ? "Select sprint" : "Select project first"} /></SelectTrigger>
                    <SelectContent>{sprints.map(sprint => <SelectItem key={sprint.id} value={sprint.id}>{sprint.name} ({sprint.startDate} – {sprint.endDate})</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Recurrence</Label>
                <Select value={form.recurrenceFrequency} onValueChange={value => setForm(current => ({
                  ...current,
                  recurrenceFrequency: value as RecurrenceFrequency,
                  recurrenceDays: value === "WEEKDAYS" ? [1, 2, 3, 4, 5] : value === "NONE" ? [] : current.recurrenceDays,
                }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="WEEKDAYS">Every weekday (Mon–Fri)</SelectItem>
                    <SelectItem value="CUSTOM">Selected working days</SelectItem>
                    <SelectItem value="NONE">One meeting only</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {form.recurrenceFrequency === "CUSTOM" && (
                <div className="space-y-1.5">
                  <Label>Working Days</Label>
                  <div className="flex flex-wrap gap-2">
                    {WEEKDAYS.map(({ day, label }) => {
                      const selected = form.recurrenceDays.includes(day);
                      return (
                        <Button key={day} type="button" size="sm" variant={selected ? "default" : "outline"} onClick={() => setForm(current => ({
                          ...current,
                          recurrenceDays: selected
                            ? current.recurrenceDays.filter(value => value !== day)
                            : [...current.recurrenceDays, day].sort((a, b) => a - b),
                        }))}>{label}</Button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label>Location</Label><Input placeholder="Optional" value={form.location} onChange={e => setForm(f => ({ ...f, location: e.target.value }))} /></div>
            <div className="space-y-1.5"><Label>Meeting Link</Label><Input placeholder="Optional URL" value={form.meetingLink} onChange={e => setForm(f => ({ ...f, meetingLink: e.target.value }))} /></div>
          </div>
          <div className="space-y-1.5">
            <Label>Meeting Description</Label>
            <Textarea placeholder={form.type === "Sprint Meeting" ? "Daily sprint progress discussion" : "Brief description…"} rows={2} value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Meeting ID <span className="text-xs text-muted-foreground">(optional)</span></Label>
              <Input placeholder="CCG-123-456" value={form.meetingId} onChange={e => setForm(f => ({ ...f, meetingId: e.target.value }))} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Participants</Label>
            <MemberMultiSelect
              selected={form.assignedMembers}
              onChange={value => setForm(f => ({ ...f, assignedMembers: value }))}
              allowedMembers={form.type === "Sprint Meeting" ? allowedSprintParticipants : undefined}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={handleSave} disabled={isSaving}>{isSaving ? "Saving…" : editingEvent ? "Update Meeting" : "Schedule Meeting"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Event Detail Dialog ────────────────────────────────────────────────────
function EventDetailDialog({ event, open, onClose, onEdit, onDelete, canModify }: {
  event: CalendarEvent | null; open: boolean; onClose: () => void; onEdit: () => void; onDelete: () => void; canModify: boolean;
}) {
  if (!event) return null;
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant="outline" className={cn("text-xs", EVENT_COLORS[eventTypeKey(event.type)] ?? "")}>{eventTypeKey(event.type)}</Badge>
            {event.priority && <Badge variant="outline" className="text-xs">{event.priority}</Badge>}
            {event.session  && <Badge variant="outline" className="text-xs">{event.session}</Badge>}
            {event.isRecurring && <Badge variant="outline" className="text-xs gap-1"><Repeat size={11} /> Recurring</Badge>}
          </div>
          <DialogTitle className="text-lg mt-1">{event.title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-2">
          {event.description && <p className="text-sm text-muted-foreground">{event.description}</p>}
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="flex items-start gap-2">
              <Clock size={14} className="text-muted-foreground mt-0.5 shrink-0" />
              <div>
                <p className="font-medium">{event.date}</p>
                {event.time && <p className="text-xs text-muted-foreground">{event.time}{event.endTime ? ` – ${event.endTime}` : ""}{event.session ? ` · ${event.session}` : ""}</p>}
                {event.isRecurring && event.seriesStartDate && event.seriesEndDate && (
                  <p className="text-xs text-muted-foreground">Series: {event.seriesStartDate} – {event.seriesEndDate}</p>
                )}
              </div>
            </div>
            {event.location && (
              <div className="flex items-start gap-2">
                <MapPin size={14} className="text-muted-foreground mt-0.5 shrink-0" />
                <p className="font-medium">{event.location}</p>
              </div>
            )}
          </div>
          {(event.projectName || event.sprintName) && (
            <div className="text-sm space-y-1">
              {event.projectName && <p><span className="font-medium">Project:</span> {event.projectName}</p>}
              {event.sprintName && <p><span className="font-medium">Sprint:</span> {event.sprintName}</p>}
            </div>
          )}
          {event.assignedMembers && event.assignedMembers.length > 0 && (
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1.5">Participants</p>
              <div className="flex flex-wrap gap-1">
                {event.assignedMembers.map(m => <span key={m} className="bg-primary/10 text-primary text-xs px-2 py-0.5 rounded-full">{m}</span>)}
              </div>
            </div>
          )}
          {(event.meetingLink || event.meetingId) && (
            <div className="rounded-lg border bg-muted/30 p-3 text-sm space-y-1">
              {event.meetingId && <p><span className="font-medium">Meeting ID:</span> {event.meetingId}</p>}
              {event.meetingLink && (
                <Button size="sm" className="mt-2" onClick={() => window.open(event.meetingLink, "_blank", "noopener,noreferrer")}>
                  Join Meeting
                </Button>
              )}
            </div>
          )}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>Close</Button>
          {event.meetingLink && <Button variant="outline" size="sm" onClick={() => window.open(event.meetingLink, "_blank", "noopener,noreferrer")}>Join</Button>}
          {canModify && (
            <>
              <Button variant="outline" size="sm" className="gap-1.5 text-destructive border-destructive/30 hover:bg-destructive/10" onClick={onDelete}><Trash2 size={13} /> Delete</Button>
              <Button size="sm" className="gap-1.5" onClick={onEdit}><Edit2 size={13} /> Edit</Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Week View ─────────────────────────────────────────────────────────────
function WeekView({ currentDate, events, onEventClick }: {
  currentDate: Date; events: CalendarEvent[]; onEventClick: (e: CalendarEvent) => void;
}) {
  const startOfWeek = new Date(currentDate);
  startOfWeek.setDate(currentDate.getDate() - currentDate.getDay());
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(startOfWeek); d.setDate(d.getDate() + i); return d; });
  const hours = Array.from({ length: 24 }, (_, i) => i);
  const today = new Date().toDateString();

  const eventsForDay = (date: Date) => {
    const dateStr = `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
    return events.filter(e => e.date === dateStr);
  };

  return (
    <div className="overflow-auto max-h-[520px] border rounded-xl">
      {/* Header */}
      <div className="grid grid-cols-8 border-b bg-muted/20 sticky top-0 z-10">
        <div className="p-2 text-xs text-muted-foreground text-center border-r">Time</div>
        {days.map(d => (
          <div key={d.toISOString()} className={cn("p-2 text-center border-r last:border-r-0", d.toDateString() === today && "bg-primary/5")}>
            <p className="text-xs text-muted-foreground">{DAY_NAMES[d.getDay()]}</p>
            <p className={cn("text-sm font-bold w-7 h-7 rounded-full flex items-center justify-center mx-auto", d.toDateString() === today ? "bg-primary text-primary-foreground" : "text-foreground")}>{d.getDate()}</p>
          </div>
        ))}
      </div>
      {/* Hourly rows */}
      {hours.map(h => (
        <div key={h} className="grid grid-cols-8 border-b min-h-[44px]">
          <div className="border-r px-2 py-1 text-[10px] text-muted-foreground text-right shrink-0">{h === 0 ? "12 AM" : h < 12 ? `${h} AM` : h === 12 ? "12 PM" : `${h-12} PM`}</div>
          {days.map(d => {
            const dayEvts = eventsForDay(d).filter(e => {
              if (!e.time) return h === 9;
              const evtH = parseInt(e.time.split(":")[0]);
              return evtH === h;
            });
            return (
              <div key={d.toISOString()} className={cn("border-r last:border-r-0 p-0.5 space-y-0.5", d.toDateString() === today && "bg-primary/3")}>
                {dayEvts.map(evt => (
                  <div key={evt.id} className={cn("text-[9px] font-medium px-1 py-0.5 rounded cursor-pointer truncate border", EVENT_COLORS[eventTypeKey(evt.type)] ?? "bg-blue-100 text-blue-700")} onClick={() => onEventClick(evt)}>
                    {evt.time && <span className="mr-1">{evt.time}</span>}
                    {evt.isRecurring && <Repeat size={9} className="inline mr-1" aria-label="Recurring meeting" />}
                    {evt.title}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

// ── Agenda View ───────────────────────────────────────────────────────────
function AgendaView({ events, onEventClick }: { events: CalendarEvent[]; onEventClick: (e: CalendarEvent) => void }) {
  const sorted = [...events].sort((a, b) => a.date.localeCompare(b.date));
  const grouped: Record<string, CalendarEvent[]> = {};
  sorted.forEach(e => { if (!grouped[e.date]) grouped[e.date] = []; grouped[e.date].push(e); });

  if (Object.keys(grouped).length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
        <CalendarDays size={40} className="mb-3 opacity-30" />
        <p>No events to show.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 max-h-[560px] overflow-y-auto pr-1">
      {Object.entries(grouped).map(([date, evts]) => {
        const d = new Date(date);
        const isToday = d.toDateString() === new Date().toDateString();
        return (
          <div key={date}>
            <div className="flex items-center gap-3 mb-2">
              <div className={cn("w-10 h-10 rounded-full flex flex-col items-center justify-center text-xs font-bold shrink-0", isToday ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
                <span className="text-[8px] uppercase">{d.toLocaleString("default", { month: "short" })}</span>
                <span className="text-sm leading-none">{d.getDate()}</span>
              </div>
              <div>
                <p className="font-semibold text-sm">{d.toLocaleString("default", { weekday: "long", month: "long", day: "numeric" })}</p>
                {isToday && <span className="text-[10px] text-primary font-bold">Today</span>}
              </div>
            </div>
            <div className="ml-13 pl-3 border-l-2 border-muted space-y-2 ml-5">
              {evts.map(evt => (
                <div key={evt.id} className={cn("flex items-center gap-3 p-3 rounded-xl border cursor-pointer hover:shadow-sm transition-all", EVENT_COLORS[eventTypeKey(evt.type)] ?? "bg-muted/30")} onClick={() => onEventClick(evt)}>
                  <div className={cn("w-2 h-full rounded-full self-stretch min-h-[16px]", DOT_COLORS[eventTypeKey(evt.type)] ?? "bg-blue-500")} />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm truncate">{evt.title}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      {evt.time && <span className="text-[10px] opacity-80">{evt.time}{evt.endTime ? ` – ${evt.endTime}` : ""}</span>}
                      {evt.isRecurring && <Repeat size={11} aria-label="Recurring meeting" />}
                      {evt.location && <span className="text-[10px] opacity-70 flex items-center gap-0.5"><MapPin size={9} />{evt.location}</span>}
                    </div>
                  </div>
                  <Badge variant="outline" className="text-[10px] shrink-0">{evt.type}</Badge>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Main Calendar Page ────────────────────────────────────────────────────
export default function CalendarPage() {
  const { toast } = useToast();
  const canModifyCalendar = getAuthSession()?.user.role !== "INTERN";
  const [currentDate, setCurrentDate] = useState(new Date());
  const [viewMode, setViewMode] = useState<ViewMode>("month");
  const [calEvents, setCalEvents] = useState<CalendarEvent[]>(
    initialMockEvents.map((e, i) => ({ ...e, id: `EVT${String(i + 1).padStart(3, "0")}` }))
  );
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [prefilledDate, setPrefilledDate] = useState<string>("");
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [showDetailDialog, setShowDetailDialog] = useState(false);
  const [scopePromptAction, setScopePromptAction] = useState<"edit" | "delete" | null>(null);
  const [editScope, setEditScope] = useState<SeriesScope>("event");

  const loadEvents = async () => {
    try {
      const [eventsRes, holidaysRes] = await Promise.allSettled([
        fetch("/api/events", { headers: { Authorization: `Bearer ${getAuthSession()?.token}` } }).then(r => r.json()),
        fetch(`/api/holidays?year=${currentDate.getFullYear()}`, { headers: { Authorization: `Bearer ${getAuthSession()?.token}` } }).then(r => r.json()),
      ]);

      const backendEvents: CalendarEvent[] = [];
      if (eventsRes.status === "fulfilled" && Array.isArray(eventsRes.value?.events)) {
        backendEvents.push(...eventsRes.value.events);
      }
      if (holidaysRes.status === "fulfilled" && Array.isArray(holidaysRes.value?.holidays)) {
        holidaysRes.value.holidays.forEach((h: { id: number | string; name: string; holidayDate?: string; date?: string; holidayType?: string; category?: string }) => {
          const holidayDate = h.holidayDate ?? h.date;
          if (!holidayDate) return;
          backendEvents.push({
            id: `HOL_${h.id}`,
            date: holidayDate,
            title: h.name,
            type: "Holiday",
            description: h.holidayType || h.category || "Government Holiday",
          });
        });
      } else {
        toast({
          title: "Unable to load holidays",
          description: holidaysRes.status === "rejected" && holidaysRes.reason instanceof Error
            ? holidaysRes.reason.message
            : holidaysRes.status === "fulfilled"
              ? holidaysRes.value?.error ?? "Try again."
              : "Try again.",
          variant: "destructive",
        });
      }

      if (eventsRes.status !== "fulfilled" || !Array.isArray(eventsRes.value?.events)) {
        throw eventsRes.status === "rejected"
          ? eventsRes.reason
          : new Error(eventsRes.value?.error ?? "Unable to load calendar events.");
      }
      setCalEvents(backendEvents);
    } catch (error) {
      toast({
        title: "Unable to load calendar events",
        description: error instanceof Error ? error.message : "Try again.",
        variant: "destructive",
      });
    }
  };

  useEffect(() => {
    loadEvents();
  }, [currentDate.getFullYear(), toast]);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDay    = new Date(year, month, 1).getDay();

  const getEventsForDay = (day: number) => {
    const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    return calEvents.filter(e => e.date === dateStr);
  };
  const getHolidaysForDay = (day: number) => getEventsForDay(day).filter(event => event.type === "Holiday");

  const monthEvents = calEvents.filter(e => {
    const d = new Date(e.date);
    return d.getFullYear() === year && d.getMonth() === month;
  });

  const nav = (delta: number) => {
    if (viewMode === "day") {
      const date = new Date(currentDate);
      date.setDate(date.getDate() + delta);
      setCurrentDate(date);
    } else if (viewMode === "week") {
      const d = new Date(currentDate);
      d.setDate(d.getDate() + delta * 7);
      setCurrentDate(d);
    } else {
      setCurrentDate(new Date(year, month + delta, 1));
    }
  };

  const handleSaveEvent = async (form: EventForm): Promise<boolean> => {
    if (!canModifyCalendar) return false;
    try {
      if (editingEvent) {
        const res = await fetch(`/api/events/${encodeURIComponent(editingEvent.id)}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${getAuthSession()?.token}`,
          },
          body: JSON.stringify({ ...form, scope: editScope }),
        });
        if (res.ok) {
          const payload = await res.json();
          if (editScope === "series" && Array.isArray(payload.events)) {
            setCalEvents(prev => [
              ...prev.filter(event => event.seriesId !== editingEvent.seriesId),
              ...payload.events,
            ]);
          } else if (payload.event) {
            setCalEvents(prev => prev.map(event => event.id === editingEvent.id ? payload.event : event));
          }
        } else {
          toast({ title: "Unable to update event", description: (await res.json().catch(() => null))?.error ?? "Try again.", variant: "destructive" });
          return false;
        }
        toast({ title: "Event updated", description: `"${form.title}" has been updated.` });
      } else {
        const res = await fetch("/api/events", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${getAuthSession()?.token}`,
          },
          body: JSON.stringify(form),
        });
        if (res.ok) {
          const payload = await res.json();
          const createdEvents = payload.events ?? (payload.event ? [payload.event] : []);
          setCalEvents(prev => [...prev, ...createdEvents]);
        } else {
          toast({ title: "Unable to create event", description: (await res.json().catch(() => null))?.error ?? "Try again.", variant: "destructive" });
          return false;
        }
        toast({ title: "Event created", description: `"${form.title}" added to calendar.` });
      }
    } catch (error) {
      toast({
        title: "Unable to save event",
        description: error instanceof Error ? error.message : "Try again.",
        variant: "destructive",
      });
      return false;
    }
    setEditingEvent(null);
    return true;
  };

  const handleDeleteEvent = async (scope: SeriesScope = "event") => {
    if (!canModifyCalendar) return;
    if (!selectedEvent) return;
    try {
      const res = await fetch(`/api/events/${encodeURIComponent(selectedEvent.id)}${scope === "series" ? "?scope=series" : ""}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${getAuthSession()?.token}` },
      });
      if (!res.ok) {
        const payload = await res.json().catch(() => null);
        throw new Error(payload?.error ?? "Unable to delete event.");
      }
      const payload = await res.json();
      const deletedIds = new Set<string>(payload.deletedIds ?? [selectedEvent.id]);
      setCalEvents(prev => prev.filter(event => !deletedIds.has(event.id)));
    } catch (error) {
      toast({
        title: "Unable to delete event",
        description: error instanceof Error ? error.message : "Try again.",
        variant: "destructive",
      });
      return;
    }
    toast({
      title: scope === "series" ? "Meeting series cancelled" : "Event deleted",
      description: scope === "series" ? `"${selectedEvent.title}" series removed.` : `"${selectedEvent.title}" removed.`,
      variant: "destructive",
    });
    setShowDetailDialog(false);
    setSelectedEvent(null);
  };

  const handleEventClick = (evt: CalendarEvent) => { setSelectedEvent(evt); setShowDetailDialog(true); };

  const handleDayClick = (day: number) => {
    if (!canModifyCalendar) return;
    const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    setEditingEvent(null);
    setPrefilledDate(dateStr);
    setShowAddDialog(true);
  };

  const VIEW_TABS: { id: ViewMode; label: string; icon: React.ElementType }[] = [
    { id: "month",  label: "Month",  icon: LayoutGrid },
    { id: "week",   label: "Week",   icon: CalendarIcon },
    { id: "day",    label: "Day",    icon: CalendarDays },
    { id: "agenda", label: "Agenda", icon: List },
  ];

  const headerLabel = viewMode === "week"
    ? (() => { const s = new Date(currentDate); s.setDate(s.getDate()-s.getDay()); const e = new Date(s); e.setDate(e.getDate()+6); return `${s.toLocaleString("default",{month:"short",day:"numeric"})} – ${e.toLocaleString("default",{month:"short",day:"numeric",year:"numeric"})}`; })()
    : viewMode === "day"
      ? currentDate.toLocaleString("default", { weekday: "long", month: "long", day: "numeric", year: "numeric" })
      : currentDate.toLocaleString("default", { month: "long", year: "numeric" });

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2"><CalendarDays size={26} className="text-primary" /> Calendar</h1>
        </div>
        {canModifyCalendar && (
          <Button className="gap-2" onClick={() => { setEditingEvent(null); setShowAddDialog(true); }}>
            <Plus size={16} /> Add New Meeting
          </Button>
        )}
      </div>

      {/* Toolbar */}
      <Card className="shadow-sm">
        <CardContent className="p-3 flex flex-wrap items-center gap-3 justify-between">
          {/* View mode tabs */}
          <div className="flex rounded-xl border bg-muted/30 p-0.5 gap-0.5">
            {VIEW_TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setViewMode(id)}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all",
                  viewMode === id ? "bg-background shadow text-foreground" : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>

          {/* Navigation */}
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setCurrentDate(new Date())}>Today</Button>
            <div className="flex border rounded-lg overflow-hidden">
              <Button variant="ghost" size="icon" className="h-8 w-8 rounded-none" onClick={() => nav(-1)}><ChevronLeft size={15} /></Button>
              <Button variant="ghost" size="icon" className="h-8 w-8 rounded-none" onClick={() => nav(1)}><ChevronRight size={15} /></Button>
            </div>
            <span className="font-semibold text-sm min-w-[180px] text-center">{headerLabel}</span>
          </div>

          {/* Legend */}
          <div className="flex flex-wrap gap-2">
            {Object.entries(DOT_COLORS).map(([type, dot]) => (
              <span key={type} className="flex items-center gap-1 text-[10px] text-muted-foreground">
                <span className={cn("w-2 h-2 rounded-full", dot)} /> {type}
              </span>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-4">
        {/* Main Calendar Area */}
        <div className="xl:col-span-3">
          {/* Month View */}
          {viewMode === "month" && (
            <Card className="shadow-sm overflow-hidden">
              <div className="grid grid-cols-7 border-b bg-muted/10">
                {DAY_NAMES.map(d => (
                  <div key={d} className="p-2.5 text-center text-xs font-semibold text-muted-foreground border-r last:border-r-0">{d}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 auto-rows-[minmax(88px,1fr)]">
                {Array.from({ length: firstDay }).map((_, i) => (
                  <div key={`blank-${i}`} className="border-r border-b bg-muted/5 p-1" />
                ))}
                {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(day => {
                  const dayEvents = getEventsForDay(day);
                  const cellDate = new Date(year, month, day);
                  const isToday = new Date().toDateString() === cellDate.toDateString();
                  const isSunday = cellDate.getDay() === 0;
                  const dayHolidays = getHolidaysForDay(day);
                  return (
                    <div
                      key={day}
                      title={dayHolidays.map(holiday => holiday.title).join(", ") || (isSunday ? "Sunday" : undefined)}
                      className={cn(
                        "border-r border-b p-1.5 transition-colors hover:bg-muted/10 group",
                        canModifyCalendar && "cursor-pointer",
                        isToday && "bg-primary/5",
                        isSunday && "bg-amber-50/60",
                        dayHolidays.length > 0 && "bg-rose-50"
                      )}
                      onClick={() => handleDayClick(day)}
                    >
                      <div className={cn(
                        "text-xs font-semibold w-6 h-6 flex items-center justify-center rounded-full mb-1",
                        isToday ? "bg-primary text-primary-foreground" : dayHolidays.length > 0 ? "bg-rose-500 text-white" : isSunday ? "text-amber-700" : "text-muted-foreground group-hover:text-foreground"
                      )}>
                        {day}
                      </div>
                      <div className="space-y-0.5">
                        {dayEvents.slice(0, 3).map(evt => (
                          <div key={evt.id} className={cn("text-[9px] font-medium px-1.5 py-0.5 rounded cursor-pointer truncate border flex items-center gap-1", EVENT_COLORS[eventTypeKey(evt.type)] ?? "bg-blue-100 text-blue-700 border-blue-200")} onClick={e => { e.stopPropagation(); handleEventClick(evt); }}>
                            <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", DOT_COLORS[eventTypeKey(evt.type)] ?? "bg-blue-500")} />
                            {evt.time && <span className="shrink-0">{evt.time}</span>}
                            {evt.isRecurring && <Repeat size={9} className="shrink-0" aria-label="Recurring meeting" />}
                            {evt.title}
                          </div>
                        ))}
                        {dayEvents.length > 3 && (
                          <p className="text-[9px] text-muted-foreground px-1">+{dayEvents.length - 3} more</p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          {/* Week View */}
          {viewMode === "week" && (
            <Card className="shadow-sm overflow-hidden">
              <WeekView currentDate={currentDate} events={calEvents} onEventClick={handleEventClick} />
            </Card>
          )}

          {viewMode === "day" && (
            <Card className="shadow-sm">
              <CardContent className="p-4">
                <AgendaView events={calEvents.filter(event => event.date === localDateString(currentDate))} onEventClick={handleEventClick} />
              </CardContent>
            </Card>
          )}

          {/* Agenda View */}
          {viewMode === "agenda" && (
            <Card className="shadow-sm">
              <CardContent className="p-4">
                <AgendaView events={calEvents} onEventClick={handleEventClick} />
              </CardContent>
            </Card>
          )}
        </div>

        {/* Sidebar: Mini calendar + Upcoming events */}
        <div className="space-y-4">
          {/* Upcoming events */}
          <Card className="shadow-sm">
            <div className="p-4 border-b bg-muted/20">
              <h3 className="font-semibold text-sm">Upcoming Events</h3>
              <p className="text-xs text-muted-foreground">{MONTH_NAMES[month]} {year}</p>
            </div>
            <CardContent className="p-3 space-y-2">
              {monthEvents.slice(0, 6).length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-4">No events this month</p>
              ) : monthEvents.slice(0, 6).map(evt => (
                <div key={evt.id} className="flex items-start gap-2.5 p-2 rounded-lg hover:bg-muted/30 cursor-pointer transition-colors" onClick={() => handleEventClick(evt)}>
                  <span className={cn("w-2 h-2 rounded-full mt-1.5 shrink-0", DOT_COLORS[eventTypeKey(evt.type)] ?? "bg-blue-500")} />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">{evt.title}</p>
                    <p className="text-[10px] text-muted-foreground">{evt.date}{evt.time ? ` · ${evt.time}${evt.endTime ? ` – ${evt.endTime}` : ""}` : ""}</p>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Filter legend */}
          <Card className="shadow-sm">
            <div className="p-4 border-b bg-muted/20"><h3 className="font-semibold text-sm">Calendar Filters</h3></div>
            <CardContent className="p-3 space-y-2">
              {[...EVENT_TYPES, "Holiday"].map(type => (
                <label key={type} className="flex items-center gap-2.5 cursor-pointer group">
                  <div className={cn("h-5 w-5 rounded-md border flex items-center justify-center", type === "Holiday" ? "bg-rose-100 text-rose-700 border-rose-200" : EVENT_COLORS[type])}>
                    <span className={cn("h-2 w-2 rounded-full", type === "Holiday" ? "bg-rose-500" : DOT_COLORS[type])} />
                  </div>
                  <span className="text-xs font-medium text-foreground">{type === "Holiday" ? "Government Holiday" : type}</span>
                </label>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>

      {canModifyCalendar && (
        <AddEventDialog
          open={showAddDialog}
          onClose={() => { setShowAddDialog(false); setEditingEvent(null); setPrefilledDate(""); setEditScope("event"); }}
          onSave={handleSaveEvent}
          editingEvent={editingEvent}
          prefilledDate={prefilledDate}
          scope={editScope}
        />
      )}
      <Dialog open={scopePromptAction !== null} onOpenChange={open => { if (!open) setScopePromptAction(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{scopePromptAction === "edit" ? "Edit recurring meeting" : "Cancel recurring meeting"}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">Apply this action to one meeting or the entire series?</p>
          <DialogFooter className="flex-col sm:flex-row">
            <Button variant="outline" onClick={() => {
              const action = scopePromptAction;
              setScopePromptAction(null);
              if (action === "edit") {
                setEditScope("event");
                setShowDetailDialog(false);
                setEditingEvent(selectedEvent);
                setShowAddDialog(true);
              } else {
                void handleDeleteEvent("event");
              }
            }}>This meeting only</Button>
            <Button variant={scopePromptAction === "delete" ? "destructive" : "default"} onClick={() => {
              const action = scopePromptAction;
              setScopePromptAction(null);
              if (action === "edit") {
                setEditScope("series");
                setShowDetailDialog(false);
                setEditingEvent(selectedEvent);
                setShowAddDialog(true);
              } else {
                void handleDeleteEvent("series");
              }
            }}>{scopePromptAction === "edit" ? "Entire series" : "Cancel entire series"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <EventDetailDialog event={selectedEvent} open={showDetailDialog} onClose={() => setShowDetailDialog(false)}
        onEdit={() => {
          if (!canModifyCalendar) return;
          if (selectedEvent?.isRecurring) {
            setScopePromptAction("edit");
            return;
          }
          setEditScope("event");
          setShowDetailDialog(false); setEditingEvent(selectedEvent); setShowAddDialog(true);
        }}
        onDelete={() => {
          if (selectedEvent?.isRecurring) {
            setScopePromptAction("delete");
            return;
          }
          void handleDeleteEvent("event");
        }}
        canModify={canModifyCalendar}
      />
    </div>
  );
}
