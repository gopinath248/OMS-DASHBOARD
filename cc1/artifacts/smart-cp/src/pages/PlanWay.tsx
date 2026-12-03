import { useEffect, useState, useCallback, useRef } from "react";
import { useParams } from "wouter";
import {
  Search, Filter, GripVertical, Bug, RefreshCw, Ticket, ClipboardList,
  Zap, CheckCircle2, Clock, AlertTriangle, BarChart3, Users, Flame,
  MessageSquare, Paperclip, FileText, Upload, Download, Trash2, Eye,
  ChevronDown, Plus, Activity, FolderOpen, List, LayoutDashboard,
  TrendingUp, CalendarDays, ChevronUp, ChevronsUpDown, Pencil, FolderKanban,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { getAuthSession, hasAdminAccess } from "@/lib/auth";
import { apiJson, APP_DATA_UPDATED_EVENT } from "@/lib/api";
import { ticketPointsForPriority } from "@/lib/taskPoints";
import { useToast } from "@/hooks/use-toast";
import { staff } from "@/data/mockData";
import { createBoardMoveAudit } from "@/lib/boardAudit";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, LineChart, Line, PieChart, Pie, Cell, Legend,
} from "recharts";

// ─── TYPES ───────────────────────────────────────────────────────────────────
type Tab = "summary" | "backlog" | "board" | "timeline" | "reports" | "documents";
type Priority = "Critical" | "High" | "Medium" | "Low";
type StoryStatus = "To Do" | "In Progress" | "Testing" | "Review" | "Done Story" | "Blocked Story";
type TicketType = "TASK" | "TICKET" | "REQUEST" | "BUG" | "CC26BUG" | "CC26CR" | "CC26SR" | "CC26IPM" | "CC26EPIC";

interface Ticket {
  id: string; itemId: string; sprintId: string | null; workItemType: "TASK" | "TICKET" | "REQUEST" | "BUG";
  version: string;
  assignedToUserId: string; description: string; type: TicketType; title: string; assignee: string;
  startDate: string; severity: string; stepsToReproduce: string; expectedResult: string; actualResult: string;
  priority: Priority; estimatedHours: number; dueDate: string;
  storyPoints: number; comments: number; attachments: number;
  progress: number; labels: string[]; status: StoryStatus;
}
interface Sprint {
  id: string; name: string; duration: string; startDate: string;
  endDate: string; status: "Active" | "Planned" | "Completed";
  goal: string; capacity: number; velocity: number; tickets: Ticket[];
}
interface ApiTask {
  id: string | number;
  itemId: string;
  version: string;
  workItemType: Ticket["workItemType"];
  title: string;
  description?: string;
  status: string;
  priority: string;
  dueDate?: string;
  assignedTo?: string;
  assignedToUserId?: string;
  sprintId?: string | null;
  startDate?: string;
  severity?: string;
  stepsToReproduce?: string;
  expectedResult?: string;
  actualResult?: string;
}
interface ApiSprint {
  id: string | number;
  name: string;
  status: string;
  startDate: string;
  endDate: string;
}
interface Doc { id: string; name: string; type: string; size: string; uploadedBy: string; date: string; category: string; }
interface ProjectAttachment { id: string; name: string; type: string; size: number; uploadedBy: string; uploadedAt: string; }
interface ProjectComment { id: string; body: string; authorUserId: string; authorName: string; createdAt: string; }
interface EmployeeOption {
  id: string;
  userId?: string;
  name: string;
  designation: string;
  role?: string;
  status?: string;
}

interface PendingSprintAssignment {
  sprintId: string;
  ticket: Ticket;
  fromStatus: StoryStatus;
  toStatus: StoryStatus;
  employeeId: string;
  reason: string;
}

// ─── CONFIG ──────────────────────────────────────────────────────────────────
const TICKET_CONFIG: Record<TicketType, { label: string; icon: React.ElementType; color: string; bg: string; border: string }> = {
  TASK:     { label: "Task",            icon: ClipboardList, color: "text-blue-700",   bg: "bg-blue-100",   border: "border-blue-300" },
  TICKET:   { label: "Ticket",          icon: Ticket,        color: "text-blue-700",   bg: "bg-blue-100",   border: "border-blue-300" },
  REQUEST:  { label: "Request",         icon: ClipboardList, color: "text-purple-700",bg: "bg-purple-100",border: "border-purple-300" },
  BUG:      { label: "Bug",             icon: Bug,           color: "text-red-700",    bg: "bg-red-100",    border: "border-red-300" },
  CC26BUG:  { label: "Bug",             icon: Bug,           color: "text-red-700",    bg: "bg-red-100",    border: "border-red-300" },
  CC26CR:   { label: "Change Request",  icon: RefreshCw,     color: "text-orange-700", bg: "bg-orange-100", border: "border-orange-300" },
  CC26SR:   { label: "Service Request", icon: Ticket,        color: "text-purple-700", bg: "bg-purple-100", border: "border-purple-300" },
  CC26IPM:  { label: "Internal PM",     icon: ClipboardList, color: "text-blue-700",   bg: "bg-blue-100",   border: "border-blue-300" },
  CC26EPIC: { label: "Epic",            icon: Zap,           color: "text-indigo-700", bg: "bg-indigo-100", border: "border-indigo-300" },
};
const PRIORITY_CONFIG: Record<Priority, { color: string; bg: string; dot: string }> = {
  Critical: { color: "text-red-700",    bg: "bg-red-100",    dot: "bg-red-500" },
  High:     { color: "text-orange-700", bg: "bg-orange-100", dot: "bg-orange-500" },
  Medium:   { color: "text-yellow-700", bg: "bg-yellow-100", dot: "bg-yellow-500" },
  Low:      { color: "text-green-700",  bg: "bg-green-100",  dot: "bg-green-500" },
};
const BOARD_COLS: { id: StoryStatus; label: string; top: string; hbg: string }[] = [
  { id: "To Do",         label: "To Do",       top: "border-t-slate-400",  hbg: "bg-slate-50" },
  { id: "In Progress",   label: "In Progress", top: "border-t-blue-500",   hbg: "bg-blue-50" },
  { id: "Review",        label: "Review",      top: "border-t-amber-500",  hbg: "bg-amber-50" },
  { id: "Testing",       label: "Testing",     top: "border-t-violet-500", hbg: "bg-violet-50" },
  { id: "Done Story",    label: "Done",        top: "border-t-green-500",  hbg: "bg-green-50" },
  { id: "Blocked Story", label: "Blocked",     top: "border-t-red-500",    hbg: "bg-red-50" },
];
const STATUS_BADGE: Record<Sprint["status"], string> = {
  Active: "bg-green-100 text-green-700 border-green-200",
  Planned: "bg-blue-100 text-blue-700 border-blue-200",
  Completed: "bg-gray-100 text-gray-500 border-gray-200",
};
const PIE_COLORS = ["#94a3b8","#3b82f6","#f59e0b","#8b5cf6","#22c55e","#ef4444"];
const CHART_COLORS = ["#3b82f6","#22c55e","#f59e0b","#ef4444","#8b5cf6"];

function formatSprintRange(startDate: string, endDate: string) {
  if (!startDate || !endDate) return "";
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  return `${start.toLocaleDateString("en-GB", { day: "2-digit", month: "short" })} - ${end.toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}`;
}

function mapTaskStatus(status: string): StoryStatus {
  switch (status) {
    case "Done":
    case "Completed":
    case "Done Story":
    case "Resolved":
    case "Closed":
    case "Fulfilled":
    case "Fixed":
    case "Retested":
      return "Done Story";
    case "Blocked":
    case "Blocked Story":
    case "Rejected":
      return "Blocked Story";
    case "In Progress":
    case "Testing":
    case "Review":
      return status;
    case "Approved":
      return "In Progress";
    default:
      return "To Do";
  }
}

function mapTaskPriority(priority: string): Priority {
  switch (priority) {
    case "Critical":
    case "High":
    case "Low":
      return priority;
    default:
      return "Medium";
  }
}

function taskStatusForSprintColumn(workItemType: Ticket["workItemType"], status: StoryStatus) {
  if (workItemType === "TASK") {
    if (status === "Done Story") return "Done";
    if (status === "Blocked Story") return "Blocked";
    return status;
  }
  if (workItemType === "TICKET") {
    if (status === "To Do") return "Open";
    if (status === "In Progress") return "In Progress";
    if (status === "Done Story") return "Resolved";
    return null;
  }
  if (workItemType === "BUG") {
    if (status === "To Do") return "New";
    if (status === "In Progress") return "In Progress";
    if (status === "Done Story") return "Fixed";
    return null;
  }
  if (status === "To Do") return "Submitted";
  if (status === "In Progress") return "Approved";
  if (status === "Done Story") return "Fulfilled";
  if (status === "Blocked Story") return "Rejected";
  return null;
}

function mapSprintStatus(status: string): Sprint["status"] {
  if (status === "Active" || status === "Completed") return status;
  return "Planned";
}

function mapApiTicket(task: ApiTask): Ticket {
  const status = mapTaskStatus(task.status);
  const type: TicketType = task.workItemType === "BUG"
    ? "BUG"
    : task.workItemType === "REQUEST"
      ? "REQUEST"
      : task.workItemType === "TICKET"
        ? "TICKET"
        : "TASK";
  return {
    id: String(task.id),
    itemId: task.itemId,
    version: task.version,
    sprintId: task.sprintId ? String(task.sprintId) : null,
    workItemType: task.workItemType,
    assignedToUserId: task.assignedToUserId ?? "",
    description: task.description ?? "",
    startDate: task.startDate ?? "",
    severity: task.severity ?? "",
    stepsToReproduce: task.stepsToReproduce ?? "",
    expectedResult: task.expectedResult ?? "",
    actualResult: task.actualResult ?? "",
    type,
    title: task.title,
    assignee: task.assignedTo || "Unassigned",
    priority: mapTaskPriority(task.priority),
    estimatedHours: 0,
    dueDate: task.dueDate ?? "",
    storyPoints: ticketPointsForPriority(task.priority),
    comments: 0,
    attachments: 0,
    progress: status === "Done Story" ? 100 : status === "In Progress" ? 50 : 0,
    labels: [],
    status,
  };
}

function mapApiSprint(sprint: ApiSprint, tasks: ApiTask[]): Sprint {
  const tickets = tasks
    .filter(task => String(task.sprintId ?? "") === String(sprint.id))
    .map(mapApiTicket);
  const completedPoints = tickets
    .filter(ticket => ticket.status === "Done Story")
    .reduce((total, ticket) => total + ticket.storyPoints, 0);

  return {
    id: String(sprint.id),
    name: sprint.name,
    duration: formatSprintRange(sprint.startDate, sprint.endDate),
    startDate: sprint.startDate,
    endDate: sprint.endDate,
    status: mapSprintStatus(sprint.status),
    goal: "",
    capacity: 0,
    velocity: completedPoints,
    tickets,
  };
}

const MOCK_DOCS: Doc[] = [
  { id:"D01", name:"Sprint Planning Document S01", type:"PDF",  size:"234 KB", uploadedBy:"Alice Johnson", date:"2026-06-16", category:"Planning" },
  { id:"D02", name:"API Architecture Design",      type:"DOCX", size:"89 KB",  uploadedBy:"Bob Smith",     date:"2026-06-17", category:"Technical" },
  { id:"D03", name:"UI/UX Wireframes v2.0",        type:"PDF",  size:"1.2 MB", uploadedBy:"Grace Kim",     date:"2026-06-18", category:"Design" },
  { id:"D04", name:"Database Schema v2",           type:"PDF",  size:"156 KB", uploadedBy:"Bob Smith",     date:"2026-06-20", category:"Technical" },
  { id:"D05", name:"Sprint Retrospective Notes",   type:"DOCX", size:"45 KB",  uploadedBy:"Sarah Lee",     date:"2026-06-21", category:"Meeting" },
  { id:"D06", name:"Security Audit Report",        type:"PDF",  size:"892 KB", uploadedBy:"Paul Anderson", date:"2026-06-25", category:"Security" },
  { id:"D07", name:"CI/CD Pipeline Setup Guide",   type:"DOCX", size:"123 KB", uploadedBy:"Henry Wilson",  date:"2026-06-24", category:"DevOps" },
  { id:"D08", name:"Performance Benchmarks",       type:"XLSX", size:"234 KB", uploadedBy:"Liam Young",    date:"2026-06-26", category:"Report" },
];

// ─── HELPERS ─────────────────────────────────────────────────────────────────
function initials(name: string) { return name.split(" ").map(n => n[0]).join("").substring(0, 2).toUpperCase(); }
const LABEL_COLORS = ["bg-blue-100 text-blue-700","bg-purple-100 text-purple-700","bg-green-100 text-green-700","bg-orange-100 text-orange-700","bg-teal-100 text-teal-700","bg-rose-100 text-rose-700"];
function labelColor(l: string) { let h = 0; for (let i = 0; i < l.length; i++) h = l.charCodeAt(i) + ((h << 5) - h); return LABEL_COLORS[Math.abs(h) % LABEL_COLORS.length]; }

// ─── TICKET CARD ─────────────────────────────────────────────────────────────
function TicketCard({ ticket, isDragging, onDragStart, onDragEnd, onEdit, onRemoveFromSprint }: {
  ticket: Ticket;
  isDragging: boolean;
  onDragStart: (id: string, event: React.DragEvent<HTMLDivElement>) => void;
  onDragEnd: () => void;
  onEdit?: (ticket: Ticket) => void;
  onRemoveFromSprint?: (ticket: Ticket) => void;
}) {
  const p = PRIORITY_CONFIG[ticket.priority];
  const t = TICKET_CONFIG[ticket.type];
  const TypeIcon = t.icon;
  return (
    <div
      draggable
      onDragStart={event => onDragStart(ticket.id, event)}
      onDragEnd={onDragEnd}
    >
    <motion.div layout initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: isDragging ? 0.4 : 1, scale: 1 }} exit={{ opacity: 0 }}
      className={cn("bg-card border rounded-xl p-3 cursor-grab active:cursor-grabbing shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all select-none", isDragging && "ring-2 ring-primary/40")}
    >
      <div className="flex items-center justify-between mb-2">
        <div className={cn("flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded border", t.bg, t.color, t.border)}>
          <TypeIcon size={9} />{ticket.itemId}
        </div>
        <div className="flex items-center gap-1">
          {onEdit && <Button size="icon" variant="ghost" className="h-6 w-6" aria-label="Edit task" onClick={event => { event.stopPropagation(); onEdit(ticket); }}><Pencil size={12} /></Button>}
          {onRemoveFromSprint && <Button size="icon" variant="ghost" className="h-6 w-6" aria-label="Move to backlog" onClick={event => { event.stopPropagation(); onRemoveFromSprint(ticket); }}><FolderOpen size={12} /></Button>}
          <GripVertical size={11} className="text-muted-foreground/40" />
        </div>
      </div>
      <p className="text-sm font-semibold leading-snug mb-2 line-clamp-2">{ticket.title}</p>
      <div className="flex items-center gap-1.5 mb-2 flex-wrap">
        <span className={cn("inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded-full", p.bg, p.color)}>
          <span className={cn("w-1.5 h-1.5 rounded-full", p.dot)} />{ticket.priority}
        </span>
        <span className="text-[9px] bg-muted text-muted-foreground px-1.5 py-0.5 rounded-full">{ticket.storyPoints} Ticket Points</span>
      </div>
      {ticket.labels.length > 0 && (
        <div className="flex gap-1 flex-wrap mb-2">
          {ticket.labels.slice(0, 2).map(l => <span key={l} className={cn("text-[8px] px-1.5 py-0.5 rounded font-medium", labelColor(l))}>{l}</span>)}
        </div>
      )}
      <Progress value={ticket.progress} className="h-1 mb-2" />
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1">
          <Avatar className="h-5 w-5"><AvatarFallback className="bg-primary/10 text-primary text-[8px] font-bold">{initials(ticket.assignee)}</AvatarFallback></Avatar>
          <span className="text-[9px] text-muted-foreground truncate max-w-[70px]">{ticket.assignee.split(" ")[0]}</span>
        </div>
        <div className="flex items-center gap-1.5 text-muted-foreground">
          <span className="flex items-center gap-0.5 text-[9px]"><MessageSquare size={9} />{ticket.comments}</span>
          <span className="flex items-center gap-0.5 text-[9px]"><Paperclip size={9} />{ticket.attachments}</span>
        </div>
      </div>
    </motion.div>
    </div>
  );
}

// ─── SUMMARY TAB ─────────────────────────────────────────────────────────────
function SummaryTab({ sprint }: { sprint: Sprint }) {
  const total = sprint.tickets.length;
  const done = sprint.tickets.filter(t => t.status === "Done Story").length;
  const blocked = sprint.tickets.filter(t => t.status === "Blocked Story").length;
  const pending = total - done - blocked;
  const pct = total ? Math.round(done / total * 100) : 0;
  const totalSP = sprint.tickets.reduce((a, b) => a + b.storyPoints, 0);
  const doneSP = sprint.tickets.filter(t => t.status === "Done Story").reduce((a, b) => a + b.storyPoints, 0);
  const recentActivity = [...sprint.tickets].sort((a, b) => b.progress - a.progress).slice(0, 6);

  return (
    <div className="space-y-4">
      {/* Sprint overview card */}
      <Card className="shadow-sm">
        <CardContent className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <h2 className="text-lg font-bold">{sprint.name}</h2>
                <Badge variant="outline" className={cn("text-xs font-semibold", STATUS_BADGE[sprint.status])}>{sprint.status}</Badge>
              </div>
              <p className="text-sm text-muted-foreground mb-1 flex items-center gap-1.5">
                <CalendarDays size={13} /> {sprint.duration}
              </p>
            </div>
            <div className="flex gap-6 text-center shrink-0">
              <div><p className="text-2xl font-bold text-primary">{sprint.velocity}</p><p className="text-xs text-muted-foreground">Velocity</p></div>
              <div><p className="text-2xl font-bold">{sprint.capacity}%</p><p className="text-xs text-muted-foreground">Capacity</p></div>
              <div><p className="text-2xl font-bold">{totalSP} TP</p><p className="text-xs text-muted-foreground">Total Ticket Points</p></div>
            </div>
          </div>
          {/* Progress bar */}
          <div className="mt-4">
            <div className="flex justify-between text-sm mb-1.5">
              <span className="font-medium">Sprint Progress</span>
              <span className="font-bold text-primary">{pct}%</span>
            </div>
            <Progress value={pct} className="h-2.5" />
            <p className="text-xs text-muted-foreground mt-1">{doneSP} of {totalSP} Ticket Points completed</p>
          </div>
        </CardContent>
      </Card>

      {/* Stat tiles */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Total Tasks",  value: total,   icon: BarChart3,    bg: "bg-blue-50",   icon_c: "text-blue-600" },
          { label: "Completed",    value: done,    icon: CheckCircle2, bg: "bg-green-50",  icon_c: "text-green-600" },
          { label: "Pending",      value: pending, icon: Clock,        bg: "bg-amber-50",  icon_c: "text-amber-600" },
          { label: "Blocked",      value: blocked, icon: AlertTriangle,bg: "bg-red-50",    icon_c: "text-red-600" },
        ].map(s => (
          <Card key={s.label} className="shadow-sm">
            <CardContent className="p-4 flex items-center gap-3">
              <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center shrink-0", s.bg)}>
                <s.icon size={18} className={s.icon_c} />
              </div>
              <div>
                <p className="text-2xl font-bold leading-none">{s.value}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{s.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Recent activity */}
      <Card className="shadow-sm">
        <CardHeader className="pb-3 pt-4 px-5">
          <CardTitle className="text-sm font-semibold flex items-center gap-2"><Activity size={15} /> Recent Activity</CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-4 space-y-2">
          {recentActivity.length === 0
            ? <p className="text-sm text-muted-foreground py-4 text-center">No tickets yet in this sprint.</p>
            : recentActivity.map(t => {
              const cfg = TICKET_CONFIG[t.type];
              const Icon = cfg.icon;
              const p = PRIORITY_CONFIG[t.priority];
              return (
                <div key={t.id} className="flex items-center gap-3 py-2 border-b last:border-0">
                  <div className={cn("w-6 h-6 rounded-full flex items-center justify-center shrink-0", cfg.bg)}>
                    <Icon size={11} className={cfg.color} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{t.title}</p>
                    <p className="text-xs text-muted-foreground">{t.itemId} · {t.assignee}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={cn("text-[10px] font-bold px-1.5 py-0.5 rounded-full", p.bg, p.color)}>{t.priority}</span>
                    <span className="text-xs text-muted-foreground">{t.progress}%</span>
                  </div>
                </div>
              );
            })
          }
        </CardContent>
      </Card>
    </div>
  );
}

// ─── BACKLOG TAB ─────────────────────────────────────────────────────────────
type SortKey = "itemId" | "title" | "priority" | "assignee" | "status" | "storyPoints";

function BacklogTab({
  sprint,
  backlogTickets,
  onAssignToSprint,
}: {
  sprint: Sprint;
  backlogTickets: Ticket[];
  onAssignToSprint?: (ticket: Ticket) => void;
}) {
  const [search, setSearch] = useState("");
  const [pf, setPf] = useState("all");
  const [tf, setTf] = useState("all");
  const [sf, setSf] = useState("all");
  const [sortKey, setSortKey] = useState<SortKey>("itemId");
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const PER_PAGE = 8;

  const PRIORITY_ORDER: Record<string, number> = { Critical: 0, High: 1, Medium: 2, Low: 3 };

  const filtered = sprint.tickets.filter(t =>
    (search === "" || t.title.toLowerCase().includes(search.toLowerCase()) || t.itemId.toLowerCase().includes(search.toLowerCase())) &&
    (pf === "all" || t.priority === pf) &&
    (tf === "all" || t.type === tf) &&
    (sf === "all" || t.status === sf)
  ).sort((a, b) => {
    let cmp = 0;
    if (sortKey === "priority") cmp = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
    else if (sortKey === "storyPoints") cmp = a.storyPoints - b.storyPoints;
    else cmp = String(a[sortKey]).localeCompare(String(b[sortKey]));
    return sortAsc ? cmp : -cmp;
  });

  const pages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const pageData = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  const toggleSort = (k: SortKey) => { if (sortKey === k) setSortAsc(s => !s); else { setSortKey(k); setSortAsc(true); } setPage(1); };
  const SortIcon = ({ k }: { k: SortKey }) => sortKey === k ? (sortAsc ? <ChevronUp size={11} /> : <ChevronDown size={11} />) : <ChevronsUpDown size={11} className="opacity-30" />;

  const STATUS_COL: Record<StoryStatus, string> = {
    "To Do": "bg-slate-100 text-slate-600", "In Progress": "bg-blue-100 text-blue-700",
    "Review": "bg-amber-100 text-amber-700", "Testing": "bg-violet-100 text-violet-700",
    "Done Story": "bg-green-100 text-green-700", "Blocked Story": "bg-red-100 text-red-700",
  };

  return (
    <div className="space-y-3">
      <Card className="shadow-sm">
        <CardHeader className="pb-2 pt-4 px-5">
          <CardTitle className="text-sm font-semibold">Unassigned Project Backlog</CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-4">
          {backlogTickets.length === 0 ? (
            <p className="text-sm text-muted-foreground">No unassigned work items are in this project's backlog.</p>
          ) : (
            <div className="space-y-2">
              {backlogTickets.map(ticket => (
                <div key={ticket.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-muted-foreground">{ticket.itemId}</p>
                    <p className="truncate text-sm font-medium">{ticket.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {ticket.priority} · {ticket.storyPoints} Ticket Points · {ticket.assignee}
                    </p>
                  </div>
                  {sprint.id && onAssignToSprint && <Button size="sm" variant="outline" onClick={() => onAssignToSprint(ticket)}>Add to {sprint.name}</Button>}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
      {sprint.id && (
        <>
      {/* Filters */}
      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[160px]">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input placeholder="Search tickets…" className="pl-8 h-9 text-sm" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
        </div>
        <Select value={pf} onValueChange={v => { setPf(v); setPage(1); }}>
          <SelectTrigger className="w-32 h-9 text-xs"><Filter size={11} className="mr-1" /><SelectValue placeholder="Priority" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Priority</SelectItem>
            {(["Critical","High","Medium","Low"] as Priority[]).map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={tf} onValueChange={v => { setTf(v); setPage(1); }}>
          <SelectTrigger className="w-36 h-9 text-xs"><SelectValue placeholder="Type" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            {(Object.keys(TICKET_CONFIG) as TicketType[]).map(k => <SelectItem key={k} value={k}>{TICKET_CONFIG[k].label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={sf} onValueChange={v => { setSf(v); setPage(1); }}>
          <SelectTrigger className="w-32 h-9 text-xs"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            {(["To Do","In Progress","Review","Testing","Done Story","Blocked Story"] as StoryStatus[]).map(s => <SelectItem key={s} value={s}>{s === "Done Story" ? "Done" : s === "Blocked Story" ? "Blocked" : s}</SelectItem>)}
          </SelectContent>
        </Select>
        <span className="text-xs text-muted-foreground ml-auto">{filtered.length} work items in {sprint.name || "the selected sprint"}</span>
      </div>

      {/* Table */}
      <Card className="shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 border-b">
              <tr>
                {([["itemId","Ticket ID"],["title","Title"],["priority","Priority"],["assignee","Assignee"],["status","Status"],["storyPoints","Ticket Points"]] as [SortKey,string][]).map(([k,l]) => (
                  <th key={k} className="px-4 py-2.5 text-left font-semibold text-xs text-muted-foreground cursor-pointer hover:text-foreground select-none whitespace-nowrap" onClick={() => toggleSort(k)}>
                    <span className="flex items-center gap-1">{l}<SortIcon k={k} /></span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pageData.length === 0
                ? <tr><td colSpan={7} className="px-4 py-10 text-center text-muted-foreground text-sm">No tickets match your filters.</td></tr>
                : pageData.map(t => {
                  const tc = TICKET_CONFIG[t.type];
                  const TI = tc.icon;
                  const pc = PRIORITY_CONFIG[t.priority];
                  return (
                    <tr key={t.id} className="border-b hover:bg-muted/20 transition-colors">
                      <td className="px-4 py-2.5">
                        <span className={cn("flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded border w-fit", tc.bg, tc.color, tc.border)}>
                          <TI size={9} />{t.itemId}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-medium max-w-[220px]"><span className="line-clamp-1">{t.title}</span></td>
                      <td className="px-4 py-2.5">
                        <span className={cn("inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full", pc.bg, pc.color)}>
                          <span className={cn("w-1.5 h-1.5 rounded-full", pc.dot)} />{t.priority}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <Avatar className="h-5 w-5"><AvatarFallback className="bg-primary/10 text-primary text-[8px]">{initials(t.assignee)}</AvatarFallback></Avatar>
                          <span className="text-xs">{t.assignee.split(" ")[0]}</span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={cn("text-[10px] font-semibold px-2 py-0.5 rounded-full", STATUS_COL[t.status])}>
                          {t.status === "Done Story" ? "Done" : t.status === "Blocked Story" ? "Blocked" : t.status}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-center font-semibold text-primary">{t.storyPoints}</td>
                    </tr>
                  );
                })
              }
            </tbody>
          </table>
        </div>
        {/* Pagination */}
        {pages > 1 && (
          <div className="flex items-center justify-between px-4 py-2.5 border-t bg-muted/20 text-xs text-muted-foreground">
            <span>Page {page} of {pages}</span>
            <div className="flex gap-1">
              <Button size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Prev</Button>
              <Button size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={page === pages} onClick={() => setPage(p => p + 1)}>Next</Button>
            </div>
          </div>
        )}
      </Card>
        </>
      )}
    </div>
  );
}

// ─── BOARD TAB ────────────────────────────────────────────────────────────────
function BoardTab({ sprint, onRequestMove, onEditTicket, onRemoveFromSprint }: {
  sprint: Sprint;
  onRequestMove: (sprintId: string, ticketId: string, fromStatus: StoryStatus, toStatus: StoryStatus) => void;
  onEditTicket?: (ticket: Ticket) => void;
  onRemoveFromSprint?: (ticket: Ticket) => void;
}) {
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<StoryStatus | null>(null);
  const [search, setSearch] = useState("");
  const [pf, setPf] = useState("all");

  const visible = (col: StoryStatus) => sprint.tickets.filter(t =>
    t.status === col &&
    (search === "" || t.title.toLowerCase().includes(search.toLowerCase())) &&
    (pf === "all" || t.priority === pf)
  );
  const startTicketDrag = (id: string, event: React.DragEvent<HTMLDivElement>) => {
    setDraggedId(id);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", id);
  };
  const clearTicketDrag = () => {
    setDraggedId(null);
    setDragOverCol(null);
  };
  const handleColumnDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
    const nextTarget = event.relatedTarget;
    if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) {
      setDragOverCol(null);
    }
  };
  const handleColumnDrop = (event: React.DragEvent<HTMLDivElement>, columnId: StoryStatus) => {
    event.preventDefault();
    const ticketId = draggedId ?? event.dataTransfer.getData("text/plain");
    const ticket = sprint.tickets.find(item => item.id === ticketId);
    clearTicketDrag();
    if (!ticket || ticket.status === columnId) return;
    onRequestMove(sprint.id, ticketId, ticket.status, columnId);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[160px]">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input placeholder="Search board…" className="pl-8 h-9 text-sm" value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <Select value={pf} onValueChange={setPf}>
          <SelectTrigger className="w-32 h-9 text-xs"><Filter size={11} className="mr-1" /><SelectValue placeholder="Priority" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Priority</SelectItem>
            {(["Critical","High","Medium","Low"] as Priority[]).map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="flex gap-3 overflow-x-auto pb-2 min-h-[400px]">
        {BOARD_COLS.map(col => {
          const cards = visible(col.id);
          const isDragOver = dragOverCol === col.id;
          return (
            <div key={col.id} className="flex-1 min-w-[180px] max-w-[240px] shrink-0"
              onDragOver={event => {
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
                setDragOverCol(col.id);
              }}
              onDrop={event => handleColumnDrop(event, col.id)}
              onDragLeave={handleColumnDragLeave}
            >
              <div className={cn("rounded-xl border-t-2 overflow-hidden transition-all", col.top, isDragOver ? "ring-2 ring-primary/30 bg-primary/5" : "")}>
                {/* Column header */}
                <div className={cn("px-3 py-2 flex items-center justify-between border-b", col.hbg)}>
                  <span className="text-xs font-bold uppercase tracking-wider">{col.label}</span>
                  <span className="text-xs font-bold bg-white/70 px-1.5 py-0.5 rounded-full">{cards.length}</span>
                </div>
                {/* Cards */}
                <div className="p-2 space-y-2 min-h-[300px]">
                  <AnimatePresence>
                    {cards.map(t => (
                      <TicketCard key={t.id} ticket={t} isDragging={draggedId === t.id}
                        onDragStart={startTicketDrag} onDragEnd={clearTicketDrag}
                        onEdit={onEditTicket} onRemoveFromSprint={onRemoveFromSprint} />
                    ))}
                  </AnimatePresence>
                  {cards.length === 0 && (
                    <div className={cn("flex items-center justify-center h-16 rounded-lg border-2 border-dashed text-xs text-muted-foreground/40 transition-colors", isDragOver ? "border-primary/40 bg-primary/5 text-primary/60" : "border-muted-foreground/20")}>
                      {isDragOver ? "Drop here" : "No tickets"}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── TIMELINE TAB ─────────────────────────────────────────────────────────────
function TimelineTab({ sprints }: { sprints: Sprint[] }) {
  const start = new Date("2026-05-01").getTime();
  const end   = new Date("2026-09-15").getTime();
  const total = end - start;

  const toLeft = (d: string) => ((new Date(d).getTime() - start) / total) * 100;
  const toWidth = (s: string, e: string) => ((new Date(e).getTime() - new Date(s).getTime()) / total) * 100;

  const BAR_COLOR: Record<Sprint["status"], string> = {
    Active: "bg-primary", Planned: "bg-blue-200", Completed: "bg-green-400",
  };
  const months = ["May", "Jun", "Jul", "Aug", "Sep"];
  const now = ((Date.now() - start) / total) * 100;

  return (
    <div className="space-y-4">
      <Card className="shadow-sm">
        <CardHeader className="pb-2 pt-4 px-5">
          <CardTitle className="text-sm font-semibold">Sprint Timeline — May to September 2026</CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5">
          {/* Month labels */}
          <div className="relative flex mb-2 text-[10px] text-muted-foreground font-medium">
            {months.map((m, i) => <div key={m} className="flex-1 text-center" style={{ left: `${(i / (months.length - 1)) * 100}%` }}>{m}</div>)}
          </div>
          {/* Grid */}
          <div className="relative border-t border-b border-dashed border-muted py-2 space-y-3">
            {/* Today marker */}
            {now >= 0 && now <= 100 && (
              <div className="absolute top-0 bottom-0 w-0.5 bg-red-400/70 z-10" style={{ left: `${now}%` }}>
                <div className="absolute -top-4 left-1 text-[9px] font-bold text-red-500 whitespace-nowrap">Today</div>
              </div>
            )}
            {[...sprints].sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime()).map(sp => {
              const left = toLeft(sp.startDate);
              const width = toWidth(sp.startDate, sp.endDate);
              const totalSP = sp.tickets.reduce((a, b) => a + b.storyPoints, 0);
              return (
                <div key={sp.id} className="relative h-9 flex items-center">
                  <div className="absolute inset-x-0 h-px bg-muted-foreground/10" />
                  <div className={cn("absolute h-7 rounded-lg flex items-center px-2.5 gap-1.5 overflow-hidden", BAR_COLOR[sp.status])}
                    style={{ left: `${left}%`, width: `${Math.max(width, 3)}%` }}>
                    <span className={cn("text-[10px] font-bold truncate", sp.status === "Planned" ? "text-slate-600" : "text-white")}>
                      {sp.name}
                    </span>
                    {totalSP > 0 && <span className={cn("text-[9px] shrink-0", sp.status === "Planned" ? "text-slate-500" : "text-white/80")}>{totalSP} TP</span>}
                  </div>
                </div>
              );
            })}
          </div>
          {/* Legend */}
          <div className="flex items-center gap-4 mt-3 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1.5"><span className="w-3 h-2 rounded bg-primary inline-block" />Active</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-2 rounded bg-blue-200 inline-block" />Planned</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-2 rounded bg-green-400 inline-block" />Completed</span>
            <span className="flex items-center gap-1.5"><span className="w-0.5 h-3 bg-red-400 inline-block" />Today</span>
          </div>
        </CardContent>
      </Card>

      {/* Sprint milestone table */}
      <Card className="shadow-sm">
        <CardHeader className="pb-2 pt-4 px-5">
          <CardTitle className="text-sm font-semibold">Milestones</CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-4">
          <table className="w-full text-sm">
            <thead><tr className="border-b text-xs text-muted-foreground">
              <th className="py-2 text-left font-semibold">Sprint</th>
              <th className="py-2 text-left font-semibold">Start</th>
              <th className="py-2 text-left font-semibold">End</th>
              <th className="py-2 text-left font-semibold">Status</th>
              <th className="py-2 text-right font-semibold">Ticket Points</th>
            </tr></thead>
            <tbody>
              {[...sprints].sort((a,b) => new Date(a.startDate).getTime()-new Date(b.startDate).getTime()).map(sp => (
                <tr key={sp.id} className="border-b last:border-0 hover:bg-muted/20">
                  <td className="py-2 font-medium">{sp.name}</td>
                  <td className="py-2 text-muted-foreground">{new Date(sp.startDate).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"})}</td>
                  <td className="py-2 text-muted-foreground">{new Date(sp.endDate).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"})}</td>
                  <td className="py-2"><Badge variant="outline" className={cn("text-xs", STATUS_BADGE[sp.status])}>{sp.status}</Badge></td>
                  <td className="py-2 text-right font-semibold text-primary">{sp.tickets.reduce((a,b)=>a+b.storyPoints,0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}

// ─── REPORTS TAB ─────────────────────────────────────────────────────────────
function ReportsTab({ sprints, sprint }: { sprints: Sprint[]; sprint: Sprint }) {
  const velocityData = sprints.filter(s => s.tickets.length > 0).map(s => ({ name: s.id, velocity: s.velocity, capacity: s.capacity }));
  const burndownData = [
    { day:"Jun 16", actual:63, ideal:63 }, { day:"Jun 17", actual:58, ideal:58.8 },
    { day:"Jun 18", actual:55, ideal:54.6 }, { day:"Jun 19", actual:52, ideal:50.4 },
    { day:"Jun 20", actual:44, ideal:46.2 }, { day:"Jun 21", actual:40, ideal:42 },
    { day:"Jun 22", actual:38, ideal:37.8 }, { day:"Jun 23", actual:35, ideal:33.6 },
    { day:"Jun 24", actual:32, ideal:29.4 }, { day:"Jun 25", actual:28, ideal:25.2 },
    { day:"Jun 26", actual:25, ideal:21 },   { day:"Jun 27", actual:21, ideal:16.8 },
    { day:"Jun 28", actual:null, ideal:12.6 }, { day:"Jun 29", actual:null, ideal:8.4 }, { day:"Jun 30", actual:null, ideal:0 },
  ];
  const statusData = [
    { name:"To Do",       value: sprint.tickets.filter(t=>t.status==="To Do").length },
    { name:"In Progress", value: sprint.tickets.filter(t=>t.status==="In Progress").length },
    { name:"Review",      value: sprint.tickets.filter(t=>t.status==="Review").length },
    { name:"Testing",     value: sprint.tickets.filter(t=>t.status==="Testing").length },
    { name:"Done",        value: sprint.tickets.filter(t=>t.status==="Done Story").length },
    { name:"Blocked",     value: sprint.tickets.filter(t=>t.status==="Blocked Story").length },
  ].filter(d => d.value > 0);
  const typeData = (Object.keys(TICKET_CONFIG) as TicketType[]).map(k => ({
    name: TICKET_CONFIG[k].label.replace(" Request",""), value: sprint.tickets.filter(t=>t.type===k).length,
  })).filter(d => d.value > 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <Card className="shadow-sm">
        <CardHeader className="pb-2 pt-4 px-5"><CardTitle className="text-sm font-semibold flex items-center gap-2"><Flame size={14} className="text-orange-500" /> Sprint Velocity</CardTitle></CardHeader>
        <CardContent className="px-5 pb-4">
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={velocityData} barGap={4}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend iconSize={10} wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="velocity" fill="#3b82f6" radius={[4,4,0,0]} name="Velocity" />
              <Bar dataKey="capacity" fill="#e2e8f0" radius={[4,4,0,0]} name="Capacity %" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card className="shadow-sm">
        <CardHeader className="pb-2 pt-4 px-5"><CardTitle className="text-sm font-semibold flex items-center gap-2"><TrendingUp size={14} className="text-blue-500" /> Sprint Burndown — S01</CardTitle></CardHeader>
        <CardContent className="px-5 pb-4">
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={burndownData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="day" tick={{ fontSize: 9 }} interval={2} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend iconSize={10} wrapperStyle={{ fontSize: 11 }} />
              <Line type="monotone" dataKey="ideal" stroke="#94a3b8" strokeDasharray="5 5" dot={false} name="Ideal" />
              <Line type="monotone" dataKey="actual" stroke="#3b82f6" strokeWidth={2} dot={false} name="Actual" connectNulls={false} />
            </LineChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card className="shadow-sm">
        <CardHeader className="pb-2 pt-4 px-5"><CardTitle className="text-sm font-semibold flex items-center gap-2"><CheckCircle2 size={14} className="text-green-500" /> Task Status Distribution</CardTitle></CardHeader>
        <CardContent className="px-5 pb-4 flex items-center justify-center">
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie data={statusData} cx="50%" cy="50%" innerRadius={50} outerRadius={75} paddingAngle={3} dataKey="value" label={({ name, value }) => `${name} (${value})`} labelLine={false}>
                {statusData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card className="shadow-sm">
        <CardHeader className="pb-2 pt-4 px-5"><CardTitle className="text-sm font-semibold flex items-center gap-2"><BarChart3 size={14} className="text-indigo-500" /> Tickets by Type</CardTitle></CardHeader>
        <CardContent className="px-5 pb-4">
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={typeData} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis type="number" tick={{ fontSize: 11 }} />
              <YAxis dataKey="name" type="category" tick={{ fontSize: 10 }} width={70} />
              <Tooltip />
              <Bar dataKey="value" radius={[0,4,4,0]} name="Count">
                {typeData.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
}

// ─── DOCUMENTS TAB ────────────────────────────────────────────────────────────
const FILE_ICON_COLOR: Record<string, string> = { PDF: "text-red-500", DOCX: "text-blue-500", XLSX: "text-green-600", CSV: "text-emerald-600", PPTX: "text-orange-500" };

function fileTypeLabel(type: string) {
  if (type.includes("pdf")) return "PDF";
  if (type.includes("word")) return "DOCX";
  if (type.includes("sheet")) return "XLSX";
  if (type.includes("csv")) return "CSV";
  return type.toUpperCase();
}

function formatBytes(size: number) {
  if (!Number.isFinite(size)) return "-";
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function DocumentsTab({ projectId }: { projectId?: string }) {
  const [docs, setDocs] = useState<Doc[]>(MOCK_DOCS);
  const [attachments, setAttachments] = useState<ProjectAttachment[]>([]);
  const [search, setSearch] = useState("");
  const [cat, setCat] = useState("all");
  const [uploading, setUploading] = useState(false);

  const categories = ["all", ...Array.from(new Set(MOCK_DOCS.map(d => d.category)))];
  const displayedDocs = projectId
    ? attachments.map(attachment => ({
        id: attachment.id,
        name: attachment.name,
        type: fileTypeLabel(attachment.type),
        size: formatBytes(attachment.size),
        uploadedBy: attachment.uploadedBy,
        date: attachment.uploadedAt,
        category: "Board",
      }))
    : docs;
  const filtered = displayedDocs.filter(d =>
    (search === "" || d.name.toLowerCase().includes(search.toLowerCase()) || d.uploadedBy.toLowerCase().includes(search.toLowerCase())) &&
    (cat === "all" || d.category === cat)
  );

  const handleDelete = (id: string) => setDocs(prev => prev.filter(d => d.id !== id));

  const loadAttachments = useCallback(() => {
    if (!projectId) return;
    apiJson<{ attachments: ProjectAttachment[] }>(`/projects/${projectId}/attachments`)
      .then(payload => setAttachments(payload.attachments))
      .catch(() => setAttachments([]));
  }, [projectId]);

  useEffect(() => {
    loadAttachments();
  }, [loadAttachments]);

  const handleUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !projectId) return;
    const formData = new FormData();
    formData.set("file", file);
    setUploading(true);
    try {
      const session = getAuthSession();
      const response = await fetch(`/api/projects/${projectId}/attachments`, {
        method: "POST",
        headers: session ? { Authorization: `Bearer ${session.token}` } : undefined,
        body: formData,
      });
      const payload = await response.json().catch(() => null) as { attachment?: ProjectAttachment; error?: string; message?: string } | null;
      if (!response.ok || !payload?.attachment) throw new Error(payload?.message ?? payload?.error ?? "Upload failed.");
      setAttachments(prev => [payload.attachment!, ...prev]);
    } catch (error) {
      alert(error instanceof Error ? error.message : "Unable to upload attachment.");
    } finally {
      setUploading(false);
    }
  };

  const openAttachment = async (id: string, name: string) => {
    if (!projectId) return;
    const session = getAuthSession();
    const response = await fetch(`/api/projects/${projectId}/attachments/${id}/download`, {
      headers: session ? { Authorization: `Bearer ${session.token}` } : undefined,
    });
    if (!response.ok) {
      alert("Unable to open attachment.");
      return;
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3">
      {/* Controls */}
      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[160px]">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input placeholder="Search documents…" className="pl-8 h-9 text-sm" value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <Select value={cat} onValueChange={setCat}>
          <SelectTrigger className="w-36 h-9 text-xs"><SelectValue placeholder="Category" /></SelectTrigger>
          <SelectContent>
            {categories.map(c => <SelectItem key={c} value={c}>{c === "all" ? "All Categories" : c}</SelectItem>)}
          </SelectContent>
        </Select>
        <label className={cn("ml-auto inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground shadow hover:bg-primary/90", uploading && "pointer-events-none opacity-60")}>
          <Upload size={13} /> {uploading ? "Uploading..." : "Upload"}
          <input type="file" className="hidden" accept=".pdf,.docx,.xlsx,.csv" onChange={handleUpload} />
        </label>
      </div>

      {/* Document list */}
      <Card className="shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 border-b">
            <tr>
              <th className="px-4 py-2.5 text-left font-semibold text-xs text-muted-foreground">Name</th>
              <th className="px-4 py-2.5 text-left font-semibold text-xs text-muted-foreground">Category</th>
              <th className="px-4 py-2.5 text-left font-semibold text-xs text-muted-foreground hidden md:table-cell">Uploaded By</th>
              <th className="px-4 py-2.5 text-left font-semibold text-xs text-muted-foreground hidden sm:table-cell">Date</th>
              <th className="px-4 py-2.5 text-left font-semibold text-xs text-muted-foreground hidden sm:table-cell">Size</th>
              <th className="px-4 py-2.5 text-right font-semibold text-xs text-muted-foreground">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0
              ? <tr><td colSpan={6} className="px-4 py-10 text-center text-muted-foreground text-sm">No documents found.</td></tr>
              : filtered.map(doc => (
                <tr key={doc.id} className="border-b last:border-0 hover:bg-muted/20 transition-colors">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center shrink-0">
                        <FileText size={14} className={FILE_ICON_COLOR[doc.type] ?? "text-muted-foreground"} />
                      </div>
                      <div>
                        <p className="font-medium text-sm leading-tight">{doc.name}</p>
                        <p className="text-[10px] text-muted-foreground font-mono">{doc.type}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3"><Badge variant="outline" className="text-[10px] font-normal">{doc.category}</Badge></td>
                  <td className="px-4 py-3 text-xs text-muted-foreground hidden md:table-cell">{doc.uploadedBy}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground hidden sm:table-cell whitespace-nowrap">{new Date(doc.date).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"})}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground hidden sm:table-cell">{doc.size}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-primary" onClick={() => openAttachment(doc.id, doc.name)}><Eye size={13} /></Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-primary" onClick={() => openAttachment(doc.id, doc.name)}><Download size={13} /></Button>
                      {!projectId && <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-destructive" onClick={() => handleDelete(doc.id)}><Trash2 size={13} /></Button>}
                    </div>
                  </td>
                </tr>
              ))
            }
          </tbody>
        </table>
      </Card>
      <p className="text-xs text-muted-foreground">{filtered.length} of {displayedDocs.length} documents</p>
    </div>
  );
}

// ─── MAIN COMPONENT ───────────────────────────────────────────────────────────
const TABS: { id: Tab; label: string; icon: React.ElementType }[] = [
  { id: "summary",   label: "Summary",   icon: LayoutDashboard },
  { id: "backlog",   label: "Backlog",   icon: List },
  { id: "board",     label: "Board",     icon: Users },
  { id: "timeline",  label: "Timeline",  icon: CalendarDays },
  { id: "reports",   label: "Reports",   icon: BarChart3 },
  { id: "documents", label: "Documents", icon: FolderOpen },
];

export interface ApiProject {
  id: string;
  name: string;
  description: string;
  category: string;
  createdBy: string;
  startDate: string;
  endDate: string;
  status: string;
  imageColor: string;
  assignedStaff: string[];
  assignedInterns: string[];
  members?: Array<{ userId: string; name: string; email: string; role: string; appRole: string; displayId: string }>;
}

function BoardCollaborationPanel({
  project,
  employees,
  onProjectUpdated,
}: {
  project?: ApiProject;
  employees: EmployeeOption[];
  onProjectUpdated: (project: ApiProject) => void;
}) {
  const [selectedUserId, setSelectedUserId] = useState("");
  const [commentBody, setCommentBody] = useState("");
  const [comments, setComments] = useState<ProjectComment[]>([]);
  const [loading, setLoading] = useState(false);

  const projectId = project?.id;
  const loadComments = useCallback(() => {
    if (!projectId) return;
    apiJson<{ comments: ProjectComment[] }>(`/projects/${projectId}/comments`)
      .then(payload => setComments(payload.comments))
      .catch(() => setComments([]));
  }, [projectId]);

  useEffect(() => {
    loadComments();
  }, [loadComments]);

  if (!project) return null;

  const addMember = async () => {
    if (!selectedUserId) return;
    setLoading(true);
    try {
      const payload = await apiJson<{ project: ApiProject }>(`/projects/${project.id}/members`, {
        method: "POST",
        body: JSON.stringify({ userId: selectedUserId, role: "COLLABORATOR" }),
      });
      onProjectUpdated(payload.project);
      setSelectedUserId("");
    } finally {
      setLoading(false);
    }
  };

  const addComment = async () => {
    if (!commentBody.trim()) return;
    setLoading(true);
    try {
      const payload = await apiJson<{ comment: ProjectComment }>(`/projects/${project.id}/comments`, {
        method: "POST",
        body: JSON.stringify({ body: commentBody.trim() }),
      });
      setComments(prev => [...prev, payload.comment]);
      setCommentBody("");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 mb-4">
      <Card className="shadow-sm">
        <CardHeader className="pb-2 pt-4 px-5">
          <CardTitle className="text-sm font-semibold flex items-center gap-2"><Users size={14} /> Board Members</CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            {(project.members ?? []).map(member => (
              <Badge key={member.userId} variant="outline" className="gap-1.5 py-1">
                {member.name || member.userId}
                <span className="text-[10px] text-muted-foreground">{member.role.toUpperCase() === "EMPLOYEE" ? "Resource" : member.role}</span>
              </Badge>
            ))}
            {(project.members ?? []).length === 0 && <p className="text-xs text-muted-foreground">No collaborators added yet.</p>}
          </div>
          <div className="flex gap-2">
            <Select value={selectedUserId} onValueChange={setSelectedUserId}>
              <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Add authorized user" /></SelectTrigger>
              <SelectContent>
                {employees.map(employee => (
                  <SelectItem key={employee.userId ?? employee.id} value={employee.userId ?? employee.id}>
                    {employee.name} - {employee.designation}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button size="sm" className="h-9" disabled={!selectedUserId || loading} onClick={addMember}>Add</Button>
          </div>
        </CardContent>
      </Card>
      <Card className="shadow-sm">
        <CardHeader className="pb-2 pt-4 px-5">
          <CardTitle className="text-sm font-semibold flex items-center gap-2"><MessageSquare size={14} /> Board Comments</CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-4 space-y-3">
          <div className="max-h-32 space-y-2 overflow-y-auto pr-1">
            {comments.length === 0 ? <p className="text-xs text-muted-foreground">No comments yet.</p> : comments.map(comment => (
              <div key={comment.id} className="rounded-lg border bg-muted/20 p-2">
                <p className="text-xs font-semibold">{comment.authorName}</p>
                <p className="text-xs text-foreground/80">{comment.body}</p>
                <p className="text-[10px] text-muted-foreground">{new Date(comment.createdAt).toLocaleString()}</p>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <Input className="h-9 text-sm" value={commentBody} onChange={event => setCommentBody(event.target.value)} placeholder="Add a comment" />
            <Button size="sm" className="h-9" disabled={!commentBody.trim() || loading} onClick={addComment}>Post</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function PlanWay() {
  const { toast } = useToast();
  const session = getAuthSession();
  const isAdmin = hasAdminAccess(session?.user.role);
  const isIntern = session?.user.role === "INTERN";
  const routeParams = useParams<{ tab?: string }>();

  const [activeTab, setActiveTab] = useState<Tab>(() => {
    const tabParam = routeParams?.tab?.toLowerCase();
    if (tabParam === "board" || tabParam === "active") return "board";
    if (tabParam === "backlog") return "backlog";
    if (tabParam === "timeline") return "timeline";
    if (tabParam === "reports") return "reports";
    if (tabParam === "documents") return "documents";
    return "board";
  });

  useEffect(() => {
    const tabParam = routeParams?.tab?.toLowerCase();
    if (tabParam === "board" || tabParam === "active") setActiveTab("board");
    else if (tabParam && ["summary", "backlog", "board", "timeline", "reports", "documents"].includes(tabParam)) {
      setActiveTab(tabParam as Tab);
    }
  }, [routeParams?.tab]);

  const [selectedId, setSelectedId] = useState("");
  const [sprintsData, setSprintsData] = useState<Sprint[]>([]);
  const [backlogTickets, setBacklogTickets] = useState<Ticket[]>([]);
  const [sprintsLoading, setSprintsLoading] = useState(false);
  const [sprintsError, setSprintsError] = useState("");
  const sprintLoadRequestId = useRef(0);
  const sprintProjectId = useRef("");

  // Projects list and selected project
  const [projectsList, setProjectsList] = useState<ApiProject[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [projectsError, setProjectsError] = useState("");

  // Edit Project dialog state
  const [showEditProjectDialog, setShowEditProjectDialog] = useState(false);
  const [editProjectForm, setEditProjectForm] = useState({
    name: "",
    description: "",
    category: "Web Application",
    status: "Active",
    startDate: "",
    endDate: "",
  });
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editError, setEditError] = useState("");

  const [showProjectDialog, setShowProjectDialog] = useState(false);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [projectForm, setProjectForm] = useState({ name: "", description: "", category: "Web Application", status: "Active", startDate: "", endDate: "", assignedEmployeeId: "" });
  const [projectSubmitting, setProjectSubmitting] = useState(false);
  const [projectError, setProjectError] = useState("");
  const [pendingSprintAssignment, setPendingSprintAssignment] = useState<PendingSprintAssignment | null>(null);
  const [assignmentEmployees, setAssignmentEmployees] = useState<EmployeeOption[]>([]);
  const [assignmentLoading, setAssignmentLoading] = useState(false);
  const [assignmentError, setAssignmentError] = useState("");
  const [editingTicket, setEditingTicket] = useState<Ticket | null>(null);
  const [taskEditForm, setTaskEditForm] = useState({
    title: "", description: "", priority: "Medium" as Priority, assignedToUserId: "", dueDate: "",
    startDate: "", severity: "Medium", stepsToReproduce: "", expectedResult: "", actualResult: "",
  });
  const [taskEditEmployees, setTaskEditEmployees] = useState<EmployeeOption[]>([]);
  const [taskEditEmployeesLoaded, setTaskEditEmployeesLoaded] = useState(false);
  const [taskEditError, setTaskEditError] = useState("");
  const [taskEditSubmitting, setTaskEditSubmitting] = useState(false);
  const [showSprintDialog, setShowSprintDialog] = useState(false);
  const [sprintForm, setSprintForm] = useState({
    sprintSlot: "1",
    startDate: "",
    endDate: "",
    name: "",
    status: "Planned" as Sprint["status"],
  });
  const [sprintError, setSprintError] = useState("");
  const [sprintSubmitting, setSprintSubmitting] = useState(false);
  const [assignmentSubmitting, setAssignmentSubmitting] = useState(false);

  const loadSprints = useCallback(async (projectId: string, preferredSprintId?: string) => {
    const requestId = ++sprintLoadRequestId.current;
    if (sprintProjectId.current !== projectId) {
      sprintProjectId.current = projectId;
      setSprintsData([]);
      setBacklogTickets([]);
      setSelectedId("");
    }
    if (!projectId) {
      setSprintsData([]);
      setBacklogTickets([]);
      setSelectedId("");
      setSprintsError("");
      setSprintsLoading(false);
      return;
    }

    try {
      setSprintsLoading(true);
      setSprintsError("");
      const [payload, tasksPayload] = await Promise.all([
        apiJson<{ sprints: ApiSprint[] }>(`/projects/${encodeURIComponent(projectId)}/sprints`),
        apiJson<{ tasks: ApiTask[] }>(`/tasks?projectId=${encodeURIComponent(projectId)}`),
      ]);
      if (requestId !== sprintLoadRequestId.current) return;
      if (!Array.isArray(payload?.sprints)) {
        throw new Error("The sprint service returned an invalid response.");
      }
      if (!Array.isArray(tasksPayload?.tasks)) {
        throw new Error("The project work-item service returned an invalid response.");
      }
      const nextSprints = payload.sprints.map(item => mapApiSprint(item, tasksPayload.tasks));
      setSprintsData(nextSprints);
      const mappedTasks = tasksPayload.tasks.map(mapApiTicket);
      setBacklogTickets(mappedTasks.filter(task => task.sprintId === null));
      setSelectedId(current => {
        const nextId = preferredSprintId ?? current;
        return nextSprints.some(item => item.id === nextId) ? nextId : nextSprints[0]?.id ?? "";
      });
    } catch (error) {
      if (requestId !== sprintLoadRequestId.current) return;
      setSprintsError(error instanceof Error ? error.message : "Unable to load sprint data.");
    } finally {
      if (requestId === sprintLoadRequestId.current) setSprintsLoading(false);
    }
  }, []);

  const loadProjects = useCallback(async () => {
    try {
      setProjectsLoading(true);
      setProjectsError("");
      const res = await apiJson<{ projects: ApiProject[] }>("/projects");
      if (!Array.isArray(res?.projects)) {
        throw new Error("The project service returned an invalid response.");
      }
      setProjectsList(res.projects);
      setSelectedProjectId(current => {
        if (current && res.projects.some(p => p.id === current)) return current;
        return res.projects[0]?.id ?? "";
      });
    } catch (error) {
      setProjectsError(error instanceof Error ? error.message : "Unable to load projects.");
    } finally {
      setProjectsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProjects();
    const handleUpdate = () => loadProjects();
    window.addEventListener("project:updated", handleUpdate);
    return () => window.removeEventListener("project:updated", handleUpdate);
  }, [loadProjects]);

  useEffect(() => {
    void loadSprints(selectedProjectId);
  }, [selectedProjectId, loadSprints]);

  useEffect(() => {
    const refreshSprints = () => void loadSprints(selectedProjectId);
    window.addEventListener(APP_DATA_UPDATED_EVENT, refreshSprints);
    return () => window.removeEventListener(APP_DATA_UPDATED_EVENT, refreshSprints);
  }, [selectedProjectId, loadSprints]);

  useEffect(() => {
    apiJson<{ employees: EmployeeOption[] }>("/employees")
      .then(payload => setEmployees(payload.employees.filter(employee => employee.status !== "Inactive")))
      .catch(() => undefined);
  }, []);

  const currentEmployeeId = staff.find(employee => employee.userId === session?.user.userId)?.id ?? session?.user.userId ?? "";
  const selectedProject = projectsList.find(p => p.id === selectedProjectId) ?? projectsList[0];
  const canEditProject = isAdmin || (selectedProject && (
    selectedProject.assignedStaff.includes(currentEmployeeId) ||
    selectedProject.assignedStaff.includes(session?.user.userId ?? "")
  ));

  const handleProjectUpdated = (project: ApiProject) => {
    setProjectsList(prev => prev.map(item => item.id === project.id ? project : item));
  };

  const createSprint = async () => {
    if (!selectedProject) return;
    setSprintError("");
    if (!sprintForm.startDate || !sprintForm.endDate) {
      setSprintError("Start date and end date are required.");
      return;
    }
    if (sprintForm.startDate.slice(0, 7) !== sprintForm.endDate.slice(0, 7)) {
      setSprintError("Sprint dates must stay inside the same month.");
      return;
    }
    setSprintSubmitting(true);
    try {
      const created = await apiJson<{ sprint: { id: string | number } }>(`/projects/${selectedProject.id}/sprints`, {
        method: "POST",
        body: JSON.stringify({
          ...sprintForm,
          sprintSlot: Number(sprintForm.sprintSlot),
          name: sprintForm.name.trim() || `Sprint ${sprintForm.sprintSlot}`,
        }),
      });
      const createdSprintId = String(created.sprint.id);
      setSelectedId(createdSprintId);
      await loadSprints(selectedProject.id, createdSprintId);
      setShowSprintDialog(false);
      setSprintForm({ sprintSlot: "1", startDate: "", endDate: "", name: "", status: "Planned" });
      toast({ title: "Sprint created", description: "Monthly sprint limit validated by the backend." });
    } catch (error) {
      setSprintError(error instanceof Error ? error.message : "Unable to create sprint.");
    } finally {
      setSprintSubmitting(false);
    }
  };

  const openEditProject = () => {
    if (!selectedProject) return;
    setEditProjectForm({
      name: selectedProject.name || "",
      description: selectedProject.description || "",
      category: selectedProject.category || "Web Application",
      status: selectedProject.status || "Active",
      startDate: selectedProject.startDate || "",
      endDate: selectedProject.endDate || "",
    });
    setEditError("");
    setShowEditProjectDialog(true);
  };

  const handleUpdateProject = async () => {
    if (!selectedProject) return;
    if (!editProjectForm.name.trim()) {
      setEditError("Project name is required.");
      return;
    }
    setEditSubmitting(true);
    setEditError("");
    try {
      const res = await apiJson<{ project: ApiProject; message?: string }>(`/projects/${selectedProject.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          ...editProjectForm,
          name: editProjectForm.name.trim(),
          description: editProjectForm.description.trim(),
        }),
      });
      if (res?.project) {
        setProjectsList(prev => prev.map(p => p.id === res.project.id ? res.project : p));
      }
      toast({
        title: "Project updated",
        description: `Project "${editProjectForm.name.trim()}" updated successfully.`,
      });
      setShowEditProjectDialog(false);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Unable to update project.");
    } finally {
      setEditSubmitting(false);
    }
  };

  useEffect(() => {
    if (!showProjectDialog) return;
    apiJson<{ employees: EmployeeOption[] }>("/employees")
      .then(payload => setEmployees(payload.employees))
      .catch(error => setProjectError(error instanceof Error ? error.message : "Unable to load resources."));
  }, [showProjectDialog]);

  useEffect(() => {
    if (!pendingSprintAssignment) return;

    let cancelled = false;
    setAssignmentLoading(true);
    setAssignmentError("");
    apiJson<{ employees: EmployeeOption[] }>("/employees")
      .then(payload => {
        if (cancelled) return;
        setAssignmentEmployees(payload.employees.filter(employee =>
          employee.status !== "Inactive" && employee.role?.toUpperCase() === "EMPLOYEE"
        ));
      })
      .catch(error => {
        if (!cancelled) {
          setAssignmentError(error instanceof Error ? error.message : "Unable to load resources.");
        }
      })
      .finally(() => {
        if (!cancelled) setAssignmentLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [pendingSprintAssignment !== null]);

  useEffect(() => {
    if (!editingTicket || taskEditEmployeesLoaded) return;
    let cancelled = false;
    apiJson<{ employees: EmployeeOption[] }>("/employees")
      .then(payload => {
        if (cancelled) return;
        setTaskEditEmployees(payload.employees.filter(employee =>
          employee.status !== "Inactive" && employee.role?.toUpperCase() === "EMPLOYEE"
        ));
        setTaskEditEmployeesLoaded(true);
      })
      .catch(error => {
        if (!cancelled) {
          setTaskEditError(error instanceof Error ? error.message : "Unable to load active assignees.");
          setTaskEditEmployeesLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [editingTicket, taskEditEmployeesLoaded]);

  const createProject = async () => {
    if (!projectForm.name.trim() || !projectForm.assignedEmployeeId) {
      setProjectError("Project name and resource assignment are required.");
      return;
    }

    setProjectSubmitting(true);
    setProjectError("");
    try {
      const res = await apiJson<{ project: ApiProject }>("/projects", {
        method: "POST",
        body: JSON.stringify({
          ...projectForm,
          name: projectForm.name.trim(),
          description: projectForm.description.trim(),
        }),
      });
      if (res?.project) {
        setProjectsList(prev => [res.project, ...prev]);
        setSelectedProjectId(res.project.id);
      }
      setProjectForm({ name: "", description: "", category: "Web Application", status: "Active", startDate: "", endDate: "", assignedEmployeeId: "" });
      setShowProjectDialog(false);
      toast({ title: "Project created", description: "New project has been created and assigned." });
    } catch (error) {
      setProjectError(error instanceof Error ? error.message : "Unable to create project.");
    } finally {
      setProjectSubmitting(false);
    }
  };

  const sprint = sprintsData.find(s => s.id === selectedId) ?? sprintsData[0] ?? {
    id: "",
    name: "",
    duration: "",
    startDate: "",
    endDate: "",
    status: "Planned" as const,
    goal: "",
    capacity: 0,
    velocity: 0,
    tickets: [],
  };

  const openTaskEditor = (ticket: Ticket) => {
    setEditingTicket(ticket);
    setTaskEditEmployeesLoaded(false);
    setTaskEditForm({
      title: ticket.title,
      description: ticket.description,
      priority: ticket.priority,
      assignedToUserId: ticket.assignedToUserId,
      dueDate: ticket.dueDate,
      startDate: ticket.startDate,
      severity: ticket.severity || "Medium",
      stepsToReproduce: ticket.stepsToReproduce,
      expectedResult: ticket.expectedResult,
      actualResult: ticket.actualResult,
    });
    setTaskEditError("");
  };

  const saveSprintTask = async () => {
    if (!editingTicket || !taskEditForm.title.trim() || !taskEditForm.assignedToUserId) {
      setTaskEditError("Title and an active assignee are required.");
      return;
    }

    setTaskEditSubmitting(true);
    setTaskEditError("");
    try {
      await apiJson<{ task: ApiTask }>(`/tasks/${encodeURIComponent(editingTicket.id)}`, {
        method: "PATCH",
        body: JSON.stringify({
          expectedVersion: editingTicket.version,
          title: taskEditForm.title.trim(),
          description: taskEditForm.description,
          priority: taskEditForm.priority,
          assignedToUserId: taskEditForm.assignedToUserId,
          dueDate: taskEditForm.dueDate || null,
          startDate: editingTicket.workItemType === "TASK" ? taskEditForm.startDate || null : undefined,
          severity: editingTicket.workItemType === "BUG" ? taskEditForm.severity : undefined,
          stepsToReproduce: editingTicket.workItemType === "BUG" ? taskEditForm.stepsToReproduce : undefined,
          expectedResult: editingTicket.workItemType === "BUG" ? taskEditForm.expectedResult : undefined,
          actualResult: editingTicket.workItemType === "BUG" ? taskEditForm.actualResult : undefined,
        }),
      });
      await loadSprints(selectedProjectId);
      setEditingTicket(null);
      toast({ title: "Work item updated", description: "Sprint Management and Task Board now use the saved task." });
    } catch (error) {
      setTaskEditError(error instanceof Error ? error.message : "Unable to update the work item.");
    } finally {
      setTaskEditSubmitting(false);
    }
  };

  const updateSprintMembership = async (ticket: Ticket, nextSprintId: string | null) => {
    try {
      await apiJson(`/tasks/${encodeURIComponent(ticket.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ expectedVersion: ticket.version, sprintId: nextSprintId }),
      });
      await loadSprints(selectedProjectId);
      toast({
        title: nextSprintId ? "Work item assigned to sprint" : "Work item moved to backlog",
        description: `${ticket.itemId} was saved.`,
      });
    } catch (error) {
      toast({
        title: "Unable to update sprint assignment",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    }
  };

  const requestSprintAssignment = (sprintId: string, ticketId: string, fromStatus: StoryStatus, toStatus: StoryStatus) => {
    const sourceSprint = sprintsData.find(item => item.id === sprintId);
    const ticket = sourceSprint?.tickets.find(item => item.id === ticketId);
    if (!ticket || ticket.status !== fromStatus) return;
    if (!taskStatusForSprintColumn(ticket.workItemType, toStatus)) {
      toast({
        title: "Status is not available for this work-item type",
        description: `${ticket.itemId} must use its existing workflow statuses.`,
        variant: "destructive",
      });
      return;
    }
    setAssignmentError("");
    setPendingSprintAssignment({
      sprintId,
      ticket,
      fromStatus,
      toStatus,
      employeeId: "",
      reason: "",
    });
  };

  const confirmSprintAssignment = async () => {
    if (!pendingSprintAssignment?.employeeId) return;
    const reason = pendingSprintAssignment.reason.trim();
    if (!reason) {
      setAssignmentError("Proof / reason for change is required.");
      return;
    }
    const employee = assignmentEmployees.find(item =>
      (item.userId ?? item.id) === pendingSprintAssignment.employeeId
    );
    if (!employee) {
      setAssignmentError("Select an active resource to assign this work.");
      return;
    }

    setAssignmentSubmitting(true);
    setAssignmentError("");
    try {
      await apiJson(`/tasks/${encodeURIComponent(pendingSprintAssignment.ticket.id)}`, {
        method: "PATCH",
        body: JSON.stringify({
          expectedVersion: pendingSprintAssignment.ticket.version,
          status: taskStatusForSprintColumn(
            pendingSprintAssignment.ticket.workItemType,
            pendingSprintAssignment.toStatus,
          ),
          assignedToUserId: pendingSprintAssignment.employeeId,
          sprintId: Number(pendingSprintAssignment.sprintId),
          changeReason: reason,
          notifyAssignment: true,
        }),
      });
      createBoardMoveAudit({
        cardId: pendingSprintAssignment.ticket.id,
        cardName: pendingSprintAssignment.ticket.title,
        oldStatus: pendingSprintAssignment.fromStatus,
        newStatus: pendingSprintAssignment.toStatus,
        reason: "Assigned to Another Person",
        comment: `Previous assignee: ${pendingSprintAssignment.ticket.assignee}. New assignee: ${employee.name}. Proof / Reason: ${reason}`,
        movedBy: session?.user.fullName ?? session?.user.userId ?? "Unknown user",
      });
      await loadSprints(selectedProjectId);
      setPendingSprintAssignment(null);
    } catch (error) {
      setAssignmentError(error instanceof Error ? error.message : "Unable to update the sprint task.");
    } finally {
      setAssignmentSubmitting(false);
    }
  };

  return (
    <div className="space-y-0 flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            <span style={{ color: "#D4AF37" }}>PLANYWAY</span>
            <span className="text-muted-foreground font-normal text-lg ml-2">/ Sprint Planning</span>
          </h1>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {projectsList.length > 0 && (
            <Select value={selectedProjectId} onValueChange={setSelectedProjectId}>
              <SelectTrigger className="w-44 h-8 text-xs gap-1">
                <FolderKanban size={12} className="text-primary shrink-0" />
                <SelectValue placeholder="Select Project" />
              </SelectTrigger>
              <SelectContent>
                {projectsList.map(p => (
                  <SelectItem key={p.id} value={p.id}>{p.name} ({p.status})</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {sprint.id && (
            <>
              <Badge variant="outline" className={cn("px-3 py-1 font-semibold text-xs", STATUS_BADGE[sprint.status])}>{sprint.status} Sprint</Badge>
              <Select value={selectedId} onValueChange={setSelectedId}>
                <SelectTrigger className="w-44 h-8 text-xs gap-1">
                  <ChevronDown size={12} /><SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {sprintsData.map(s => <SelectItem key={s.id} value={s.id}>{s.name} ({s.status})</SelectItem>)}
                </SelectContent>
              </Select>
            </>
          )}

          {canEditProject && selectedProject && (
            <Button size="sm" variant="outline" className="gap-1.5 h-8 text-xs" onClick={openEditProject}>
              <Pencil size={12} /> Edit Project
            </Button>
          )}

          {isAdmin && (
            <Button size="sm" variant="outline" className="gap-1.5 h-8 text-xs" onClick={() => { setProjectError(""); setShowProjectDialog(true); }}>
              <Plus size={13} /> New Project
            </Button>
          )}

          {selectedProject && !isIntern && (
            <Button size="sm" variant="outline" className="gap-1.5 h-8 text-xs" onClick={() => { setSprintError(""); setShowSprintDialog(true); }}>
              <CalendarDays size={13} /> New Sprint
            </Button>
          )}

          {!isIntern && (
            <Button size="sm" className="gap-1.5 h-8 text-xs" onClick={() => {
              const params = new URLSearchParams({ createTicket: "1" });
              if (selectedProject) params.set("projectId", selectedProject.id);
              if (sprint.id) params.set("sprintId", sprint.id);
              window.location.assign(`/tasks?${params.toString()}`);
            }}>
              <Plus size={13} /> New Ticket
            </Button>
          )}
        </div>
      </div>

      {/* Edit Project Dialog */}
      <Dialog open={showEditProjectDialog} onOpenChange={setShowEditProjectDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Pencil size={16} /> Edit Project: {selectedProject?.name}
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="space-y-1.5">
              <Label>Project name <span className="text-destructive">*</span></Label>
              <Input
                value={editProjectForm.name}
                onChange={e => setEditProjectForm(prev => ({ ...prev, name: e.target.value }))}
                placeholder="Website Development"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Input
                value={editProjectForm.description}
                onChange={e => setEditProjectForm(prev => ({ ...prev, description: e.target.value }))}
                placeholder="Project description"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select
                  value={editProjectForm.category}
                  onValueChange={value => setEditProjectForm(prev => ({ ...prev, category: value }))}
                >
                  <SelectTrigger><SelectValue placeholder="Select Category" /></SelectTrigger>
                  <SelectContent>
                    {["Web Application", "Mobile App", "UI/UX Design", "Data & AI", "Infrastructure", "Research", "HR & Operations"].map(c => (
                      <SelectItem key={c} value={c}>{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select
                  value={editProjectForm.status}
                  onValueChange={value => setEditProjectForm(prev => ({ ...prev, status: value }))}
                >
                  <SelectTrigger><SelectValue placeholder="Select Status" /></SelectTrigger>
                  <SelectContent>
                    {["Planning", "Active", "On Hold", "Completed", "Cancelled"].map(s => (
                      <SelectItem key={s} value={s}>{s}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Start date</Label>
                <Input
                  type="date"
                  value={editProjectForm.startDate}
                  onChange={e => setEditProjectForm(prev => ({ ...prev, startDate: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>End date</Label>
                <Input
                  type="date"
                  value={editProjectForm.endDate}
                  onChange={e => setEditProjectForm(prev => ({ ...prev, endDate: e.target.value }))}
                />
              </div>
            </div>
            {editError && <p className="text-sm text-destructive">{editError}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowEditProjectDialog(false)}>Cancel</Button>
            <Button onClick={handleUpdateProject} disabled={editSubmitting}>
              {editSubmitting ? "Saving Changes..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showProjectDialog} onOpenChange={setShowProjectDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Create and Assign Project</DialogTitle></DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="space-y-1.5">
              <Label>Project name</Label>
              <Input value={projectForm.name} onChange={e => setProjectForm(prev => ({ ...prev, name: e.target.value }))} placeholder="Website Development" />
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Input value={projectForm.description} onChange={e => setProjectForm(prev => ({ ...prev, description: e.target.value }))} placeholder="Project description" />
            </div>
            <div className="space-y-1.5">
              <Label>Assign resource</Label>
              <Select value={projectForm.assignedEmployeeId} onValueChange={value => setProjectForm(prev => ({ ...prev, assignedEmployeeId: value }))}>
                <SelectTrigger><SelectValue placeholder="Select a resource" /></SelectTrigger>
                <SelectContent>
                  {employees.map(employee => <SelectItem key={employee.id} value={employee.id}>{employee.name} - {employee.designation}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label>Start date</Label><Input type="date" value={projectForm.startDate} onChange={e => setProjectForm(prev => ({ ...prev, startDate: e.target.value }))} /></div>
              <div className="space-y-1.5"><Label>End date</Label><Input type="date" value={projectForm.endDate} onChange={e => setProjectForm(prev => ({ ...prev, endDate: e.target.value }))} /></div>
            </div>
            {projectError && <p className="text-sm text-destructive">{projectError}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowProjectDialog(false)}>Cancel</Button>
            <Button onClick={createProject} disabled={projectSubmitting}>{projectSubmitting ? "Creating..." : "Create Project"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showSprintDialog} onOpenChange={setShowSprintDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Create Monthly Sprint</DialogTitle></DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Sprint slot</Label>
                <Select value={sprintForm.sprintSlot} onValueChange={value => setSprintForm(prev => ({ ...prev, sprintSlot: value }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">Sprint 1</SelectItem>
                    <SelectItem value="2">Sprint 2</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select value={sprintForm.status} onValueChange={value => setSprintForm(prev => ({ ...prev, status: value as Sprint["status"] }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(["Planned", "Active", "Completed"] as Sprint["status"][]).map(status => <SelectItem key={status} value={status}>{status}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Sprint name</Label>
              <Input value={sprintForm.name} onChange={event => setSprintForm(prev => ({ ...prev, name: event.target.value }))} placeholder={`Sprint ${sprintForm.sprintSlot}`} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Start date</Label>
                <Input type="date" value={sprintForm.startDate} onChange={event => setSprintForm(prev => ({ ...prev, startDate: event.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>End date</Label>
                <Input type="date" value={sprintForm.endDate} onChange={event => setSprintForm(prev => ({ ...prev, endDate: event.target.value }))} />
              </div>
            </div>
            {sprintError && <p className="text-sm text-destructive">{sprintError}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowSprintDialog(false)}>Cancel</Button>
            <Button onClick={createSprint} disabled={sprintSubmitting}>{sprintSubmitting ? "Creating..." : "Create Sprint"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={pendingSprintAssignment !== null} onOpenChange={open => !open && setPendingSprintAssignment(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Assign Work</DialogTitle></DialogHeader>
          {pendingSprintAssignment && (
            <div className="space-y-4 py-2">
              <div className="rounded-lg border bg-muted/20 p-3 space-y-1.5">
                <p className="text-[10px] font-semibold uppercase text-muted-foreground">Task Name</p>
                <p className="text-sm font-semibold leading-snug">{pendingSprintAssignment.ticket.title}</p>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-lg border p-3">
                  <p className="text-[10px] font-semibold uppercase text-muted-foreground">From Status</p>
                  <p className="font-medium">{pendingSprintAssignment.fromStatus}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-[10px] font-semibold uppercase text-muted-foreground">To Status</p>
                  <p className="font-medium">{pendingSprintAssignment.toStatus}</p>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Assign To <span className="text-destructive">*</span></Label>
                <Select
                  value={pendingSprintAssignment.employeeId}
                  onValueChange={employeeId => setPendingSprintAssignment(current =>
                    current ? { ...current, employeeId } : current
                  )}
                  disabled={assignmentLoading || Boolean(assignmentError)}
                >
                  <SelectTrigger><SelectValue placeholder={assignmentLoading ? "Loading resources..." : "Select Resource"} /></SelectTrigger>
                  <SelectContent>
                    {assignmentEmployees.map(employee => (
                      <SelectItem key={employee.id} value={employee.userId ?? employee.id}>
                        {employee.name} - {employee.designation}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Proof / Reason for Change <span className="text-destructive">*</span></Label>
                <Textarea
                  value={pendingSprintAssignment.reason}
                  onChange={event => {
                    setPendingSprintAssignment(current => current ? { ...current, reason: event.target.value } : current);
                    if (assignmentError === "Proof / reason for change is required.") setAssignmentError("");
                  }}
                  placeholder="Document why this work is being moved or reassigned."
                  className="min-h-[90px]"
                />
              </div>
              {assignmentError && <p className="text-sm text-destructive">{assignmentError}</p>}
              {!assignmentLoading && !assignmentError && assignmentEmployees.length === 0 && (
                <p className="text-sm text-muted-foreground">No active resources are available to assign.</p>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPendingSprintAssignment(null)}>Cancel</Button>
            <Button
              onClick={confirmSprintAssignment}
              disabled={assignmentLoading || assignmentSubmitting || Boolean(assignmentError) || !pendingSprintAssignment?.employeeId || !pendingSprintAssignment?.reason.trim()}
            >
              {assignmentSubmitting ? "Saving..." : "Assign"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={editingTicket !== null} onOpenChange={open => !open && setEditingTicket(null)}>
        <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit {editingTicket?.itemId ?? "Work Item"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Title</Label>
              <Input value={taskEditForm.title} onChange={event => setTaskEditForm(current => ({ ...current, title: event.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea rows={3} value={taskEditForm.description} onChange={event => setTaskEditForm(current => ({ ...current, description: event.target.value }))} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Priority / Ticket Points</Label>
                <Select value={taskEditForm.priority} onValueChange={priority => setTaskEditForm(current => ({ ...current, priority: priority as Priority }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(["Low", "Medium", "High", "Critical"] as Priority[]).map(priority => (
                      <SelectItem key={priority} value={priority}>{priority} · {ticketPointsForPriority(priority)} TP</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Assignee</Label>
                <Select value={taskEditForm.assignedToUserId} onValueChange={assignedToUserId => setTaskEditForm(current => ({ ...current, assignedToUserId }))}>
                  <SelectTrigger><SelectValue placeholder="Select an active resource" /></SelectTrigger>
                  <SelectContent>
                    {taskEditEmployees.map(employee => (
                      <SelectItem key={employee.userId ?? employee.id} value={employee.userId ?? employee.id}>{employee.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className={editingTicket?.workItemType === "TASK" ? "grid grid-cols-2 gap-3" : "space-y-1.5"}>
              {editingTicket?.workItemType === "TASK" && (
                <div className="space-y-1.5">
                  <Label>Start date</Label>
                  <Input type="date" value={taskEditForm.startDate} onChange={event => setTaskEditForm(current => ({ ...current, startDate: event.target.value }))} />
                </div>
              )}
              <div className="space-y-1.5">
                <Label>Due date</Label>
                <Input type="date" value={taskEditForm.dueDate} onChange={event => setTaskEditForm(current => ({ ...current, dueDate: event.target.value }))} />
              </div>
            </div>
            {editingTicket?.workItemType === "BUG" && (
              <div className="space-y-3 rounded-lg border p-3">
                <div className="space-y-1.5">
                  <Label>Severity</Label>
                  <Select value={taskEditForm.severity} onValueChange={severity => setTaskEditForm(current => ({ ...current, severity }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{(["Low", "Medium", "High", "Critical"]).map(severity => <SelectItem key={severity} value={severity}>{severity}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Steps to reproduce</Label>
                  <Textarea rows={2} value={taskEditForm.stepsToReproduce} onChange={event => setTaskEditForm(current => ({ ...current, stepsToReproduce: event.target.value }))} />
                </div>
                <div className="space-y-1.5">
                  <Label>Expected result</Label>
                  <Textarea rows={2} value={taskEditForm.expectedResult} onChange={event => setTaskEditForm(current => ({ ...current, expectedResult: event.target.value }))} />
                </div>
                <div className="space-y-1.5">
                  <Label>Actual result</Label>
                  <Textarea rows={2} value={taskEditForm.actualResult} onChange={event => setTaskEditForm(current => ({ ...current, actualResult: event.target.value }))} />
                </div>
              </div>
            )}
            {taskEditError && <p className="text-sm text-destructive">{taskEditError}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingTicket(null)}>Cancel</Button>
            <Button onClick={saveSprintTask} disabled={taskEditSubmitting}>
              {taskEditSubmitting ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Tab bar */}
      <BoardCollaborationPanel project={selectedProject} employees={employees} onProjectUpdated={handleProjectUpdated} />

      {/* Tab bar */}
      <div className="flex border-b mb-4 overflow-x-auto">
        {TABS.map(t => {
          const Icon = t.icon;
          const isActive = activeTab === t.id;
          return (
            <button key={t.id} onClick={() => setActiveTab(t.id)}
              className={cn("flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors",
                isActive ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
              )}>
              <Icon size={14} />{t.label}
            </button>
          );
        })}
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-auto">
        {activeTab === "documents" ? (
          <DocumentsTab projectId={selectedProject?.id} />
        ) : projectsLoading ? (
          <p className="text-sm text-muted-foreground">Loading projects...</p>
        ) : sprintsLoading ? (
          <p className="text-sm text-muted-foreground">Loading sprint data...</p>
        ) : projectsError ? (
          <p className="text-sm text-destructive">{projectsError}</p>
        ) : sprintsError ? (
          <p className="text-sm text-destructive">{sprintsError}</p>
        ) : !selectedProjectId ? (
          <p className="text-sm text-muted-foreground">No projects are available to display.</p>
        ) : !sprint.id && activeTab !== "backlog" ? (
          <p className="text-sm text-muted-foreground">No sprints have been created for this project.</p>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div key={activeTab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
              {activeTab === "summary"   && <SummaryTab sprint={sprint} />}
              {activeTab === "backlog" && (
                <BacklogTab
                  sprint={sprint}
                  backlogTickets={backlogTickets}
                  onAssignToSprint={isAdmin ? ticket => updateSprintMembership(ticket, sprint.id) : undefined}
                />
              )}
              {activeTab === "board" && (
                <div className="space-y-6">
                  {sprintsData.map(boardSprint => (
                    <section key={boardSprint.id} className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h2 className="text-base font-semibold">{boardSprint.name}</h2>
                          <p className="text-xs text-muted-foreground">{boardSprint.duration}</p>
                        </div>
                        <Badge variant="outline" className={cn("text-xs font-semibold", STATUS_BADGE[boardSprint.status])}>
                          {boardSprint.status}
                        </Badge>
                      </div>
                      <BoardTab
                        sprint={boardSprint}
                        onRequestMove={requestSprintAssignment}
                        onEditTicket={isAdmin ? openTaskEditor : undefined}
                        onRemoveFromSprint={isAdmin ? ticket => updateSprintMembership(ticket, null) : undefined}
                      />
                    </section>
                  ))}
                </div>
              )}
              {activeTab === "timeline"  && <TimelineTab sprints={sprintsData} />}
              {activeTab === "reports"   && <ReportsTab sprints={sprintsData} sprint={sprint} />}
            </motion.div>
          </AnimatePresence>
        )}
      </div>
    </div>
  );
}
