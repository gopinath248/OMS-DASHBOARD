export const WORK_ITEM_TYPES = ["TICKET", "REQUEST", "BUG", "TASK"] as const;
export type WorkItemType = typeof WORK_ITEM_TYPES[number];

const WORK_ITEM_PREFIX: Record<WorkItemType, string> = {
  TICKET: "TKT",
  REQUEST: "REQ",
  BUG: "BUG",
  TASK: "TSK",
};

export const WORK_ITEM_STATUSES: Record<WorkItemType, readonly string[]> = {
  TICKET: ["Open", "In Progress", "Resolved", "Closed"],
  REQUEST: ["Submitted", "Approved", "Fulfilled", "Rejected", "Closed"],
  BUG: ["New", "In Progress", "Fixed", "Retested", "Reopened", "Closed"],
  TASK: ["To Do", "In Progress", "Testing", "Review", "Blocked", "Done", "Completed"],
};

const STATUS_TRANSITIONS: Record<WorkItemType, Record<string, readonly string[]>> = {
  TICKET: { Open: ["In Progress"], "In Progress": ["Open", "Resolved"], Resolved: ["In Progress", "Closed"], Closed: ["Open"] },
  REQUEST: { Submitted: ["Approved", "Rejected"], Approved: ["Fulfilled", "Rejected"], Fulfilled: ["Closed"], Rejected: ["Submitted", "Closed"], Closed: ["Submitted"] },
  BUG: { New: ["In Progress"], "In Progress": ["New", "Fixed"], Fixed: ["In Progress", "Retested"], Retested: ["Reopened", "Closed"], Reopened: ["In Progress"], Closed: ["Reopened"] },
  TASK: { "To Do": ["In Progress"], "In Progress": ["To Do", "Testing", "Review", "Blocked", "Done", "Completed"], Testing: ["In Progress", "Review", "Done", "Completed", "Blocked"], Review: ["In Progress", "Testing", "Done", "Completed", "Blocked"], Blocked: ["To Do", "In Progress"], Done: ["In Progress"], Completed: ["In Progress"] },
};

export function normalizeWorkItemType(value: unknown): WorkItemType | null {
  const type = value === null || value === undefined ? "TASK" : String(value).trim().toUpperCase();
  return WORK_ITEM_TYPES.includes(type as WorkItemType) ? type as WorkItemType : null;
}

export function formatWorkItemId(id: unknown, type: WorkItemType, createdAt: unknown) {
  const createdDate = createdAt instanceof Date ? createdAt : new Date(String(createdAt));
  const yearMonth = Number.isNaN(createdDate.getTime())
    ? new Date().toISOString().slice(2, 7).replace("-", "")
    : createdDate.toISOString().slice(2, 7).replace("-", "");
  return `CCG-${WORK_ITEM_PREFIX[type]}-${yearMonth}-${String(id).padStart(3, "0")}`;
}

export function isValidWorkItemStatus(type: WorkItemType, status: string) {
  return WORK_ITEM_STATUSES[type].includes(status);
}

export function canTransitionWorkItem(type: WorkItemType, previousStatus: string, nextStatus: string) {
  if (previousStatus === nextStatus) return isValidWorkItemStatus(type, nextStatus);
  if (type === "TASK") return isValidWorkItemStatus(type, nextStatus);
  return STATUS_TRANSITIONS[type][previousStatus]?.includes(nextStatus) ?? false;
}
