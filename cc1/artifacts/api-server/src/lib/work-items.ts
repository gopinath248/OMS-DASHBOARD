export const WORK_ITEM_TYPES = ["TICKET", "REQUEST", "BUG", "TASK"] as const;
export type WorkItemType = typeof WORK_ITEM_TYPES[number];

const WORK_ITEM_PREFIX: Record<WorkItemType, string> = {
  TICKET: "TKT",
  REQUEST: "REQ",
  BUG: "BUG",
  TASK: "TSK",
};

const TASK_ID_SEQUENCE_LIMIT = 999;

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

export function workItemYearMonth(date: Date) {
  return Number(date.toISOString().slice(2, 7).replace("-", ""));
}

export function taskIdForSequence(yearMonth: number, sequence: number) {
  if (!Number.isInteger(yearMonth) || !Number.isInteger(sequence) || sequence < 1 || sequence > TASK_ID_SEQUENCE_LIMIT) {
    throw new RangeError("Task ID sequence must be between 001 and 999.");
  }
  return -(yearMonth * 1000 + sequence);
}

export function workItemIdForSequence(yearMonth: number, sequence: number, type: WorkItemType) {
  if (!Number.isInteger(yearMonth) || !Number.isInteger(sequence) || sequence < 1 || sequence > TASK_ID_SEQUENCE_LIMIT) {
    throw new RangeError("Work-item ID sequence must be between 001 and 999.");
  }
  return `CCG-${WORK_ITEM_PREFIX[type]}-${String(yearMonth).padStart(4, "0")}-${String(sequence).padStart(3, "0")}`;
}

function taskIdSequence(id: unknown, yearMonth: number) {
  const numericId = Number(id);
  if (!Number.isSafeInteger(numericId)) return null;

  if (numericId < 0) {
    const encodedId = Math.abs(numericId);
    if (Math.floor(encodedId / 1000) !== yearMonth) return null;
    return encodedId % 1000;
  }

  return numericId;
}

function workItemSequence(id: unknown, yearMonth: number, type: WorkItemType) {
  if (typeof id === "string") {
    const match = /^CCG-([A-Z]+)-(\d{4})-(\d{3})$/.exec(id);
    if (match?.[1] === WORK_ITEM_PREFIX[type] && Number(match[2]) === yearMonth) {
      return Number(match[3]);
    }
  }
  return taskIdSequence(id, yearMonth);
}

export function nextAvailableTaskSequence(existingIds: readonly unknown[], yearMonth: number) {
  const occupied = new Set<number>();
  for (const id of existingIds) {
    const sequence = taskIdSequence(id, yearMonth);
    if (sequence !== null && sequence >= 1 && sequence <= TASK_ID_SEQUENCE_LIMIT) {
      occupied.add(sequence);
    }
  }

  for (let sequence = 1; sequence <= TASK_ID_SEQUENCE_LIMIT; sequence += 1) {
    if (!occupied.has(sequence)) return sequence;
  }
  return null;
}

export function nextAvailableWorkItemSequence(existingIds: readonly unknown[], yearMonth: number, type: WorkItemType) {
  const occupied = new Set<number>();
  for (const id of existingIds) {
    const sequence = workItemSequence(id, yearMonth, type);
    if (sequence !== null && sequence >= 1 && sequence <= TASK_ID_SEQUENCE_LIMIT) {
      occupied.add(sequence);
    }
  }

  for (let sequence = 1; sequence <= TASK_ID_SEQUENCE_LIMIT; sequence += 1) {
    if (!occupied.has(sequence)) return sequence;
  }
  return null;
}

export function formatWorkItemId(id: unknown, type: WorkItemType, createdAt: unknown, persistedId?: unknown) {
  const createdDate = createdAt instanceof Date ? createdAt : new Date(String(createdAt));
  const validCreatedDate = Number.isNaN(createdDate.getTime()) ? new Date() : createdDate;
  const yearMonth = workItemYearMonth(validCreatedDate);
  const persistedSequence = typeof persistedId === "string"
    ? workItemSequence(persistedId, yearMonth, type)
    : null;
  if (persistedSequence !== null && persistedSequence >= 1 && persistedSequence <= TASK_ID_SEQUENCE_LIMIT) {
    return workItemIdForSequence(yearMonth, persistedSequence, type);
  }
  const sequence = taskIdSequence(id, yearMonth);
  return `CCG-${WORK_ITEM_PREFIX[type]}-${String(yearMonth).padStart(4, "0")}-${String(sequence ?? id).padStart(3, "0")}`;
}

export function isValidWorkItemStatus(type: WorkItemType, status: string) {
  return WORK_ITEM_STATUSES[type].includes(status);
}

export function canTransitionWorkItem(type: WorkItemType, previousStatus: string, nextStatus: string) {
  if (previousStatus === nextStatus) return isValidWorkItemStatus(type, nextStatus);
  if (type === "TASK") return isValidWorkItemStatus(type, nextStatus);
  return STATUS_TRANSITIONS[type][previousStatus]?.includes(nextStatus) ?? false;
}
