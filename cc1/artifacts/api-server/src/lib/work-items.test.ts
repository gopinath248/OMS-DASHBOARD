import assert from "node:assert/strict";
import test from "node:test";
import {
  canTransitionWorkItem,
  formatWorkItemId,
  isValidWorkItemStatus,
  nextAvailableTaskSequence,
  nextAvailableWorkItemSequence,
  taskIdForSequence,
  workItemIdForSequence,
  workItemYearMonth,
} from "./work-items";

test("formats each work-item ID with its creation month and a three-digit task sequence", () => {
  const createdAt = new Date("2026-10-29T12:00:00.000Z");
  assert.equal(formatWorkItemId(1, "TICKET", createdAt), "CCG-TKT-2610-001");
  assert.equal(formatWorkItemId(42, "REQUEST", createdAt), "CCG-REQ-2610-042");
  assert.equal(formatWorkItemId(7, "BUG", createdAt), "CCG-BUG-2610-007");
  assert.equal(formatWorkItemId(1234, "TASK", createdAt), "CCG-TSK-2610-1234");
  assert.equal(formatWorkItemId(taskIdForSequence(2610, 3), "TASK", createdAt), "CCG-TSK-2610-003");
  assert.equal(formatWorkItemId(taskIdForSequence(2610, 3), "TICKET", createdAt), "CCG-TKT-2610-003");
  assert.equal(formatWorkItemId(42, "TASK", createdAt), "CCG-TSK-2610-042");
  assert.equal(formatWorkItemId(15, "TICKET", new Date("2026-11-04T12:00:00.000Z"), "CCG-TKT-2611-001"), "CCG-TKT-2611-001");
  assert.equal(formatWorkItemId(2147483647, "TICKET", new Date("2026-11-04T12:00:00.000Z"), 2147483647), "CCG-TKT-2611-2147483647");
  assert.equal(formatWorkItemId(15, "TICKET", new Date("2026-11-04T12:00:00.000Z"), "CCG-TKT-2611-000"), "CCG-TKT-2611-015");
});

test("allocates the smallest available task sequence and resets each month", () => {
  assert.equal(nextAvailableTaskSequence([], 2610), 1);
  assert.equal(nextAvailableTaskSequence([1, 2, 3], 2610), 4);
  assert.equal(nextAvailableTaskSequence([1, 2, 4, 6], 2610), 3);
  assert.equal(nextAvailableTaskSequence([1, 2, 3, 4, 6], 2610), 5);
  assert.equal(nextAvailableTaskSequence([1, 4, 6], 2610), 2);
  assert.equal(nextAvailableTaskSequence([
    taskIdForSequence(2610, 1),
    taskIdForSequence(2610, 2),
    taskIdForSequence(2610, 4),
    taskIdForSequence(2610, 6),
  ], 2610), 3);
  assert.equal(nextAvailableTaskSequence([
    taskIdForSequence(2610, 1),
    taskIdForSequence(2610, 2),
    taskIdForSequence(2610, 3),
    taskIdForSequence(2610, 4),
    taskIdForSequence(2610, 6),
  ], 2610), 5);
  assert.equal(nextAvailableTaskSequence([taskIdForSequence(2610, 1)], 2611), 1);
  assert.equal(workItemYearMonth(new Date("2026-11-01T00:00:00.000Z")), 2611);
});

test("stops allocating after all three-digit task sequences are occupied", () => {
  const occupied = Array.from({ length: 999 }, (_, index) => index + 1);
  assert.equal(nextAvailableTaskSequence(occupied, 2610), null);
});

test("allocates persisted ticket display IDs independently from task primary keys", () => {
  assert.equal(workItemIdForSequence(2611, 1, "TICKET"), "CCG-TKT-2611-001");
  assert.equal(nextAvailableWorkItemSequence([], 2611, "TICKET"), 1);
  assert.equal(nextAvailableWorkItemSequence(["CCG-TKT-2611-001"], 2611, "TICKET"), 2);
  assert.equal(nextAvailableWorkItemSequence([15, "CCG-TKT-2611-001"], 2611, "TICKET"), 2);
  assert.equal(nextAvailableWorkItemSequence(["CCG-TKT-2610-001"], 2611, "TICKET"), 1);
  assert.equal(nextAvailableWorkItemSequence(
    Array.from({ length: 999 }, (_, index) => workItemIdForSequence(2611, index + 1, "TICKET")),
    2611,
    "TICKET",
  ), null);
});

test("allows only configured statuses and work-item transitions", () => {
  assert.equal(isValidWorkItemStatus("REQUEST", "Rejected"), true);
  assert.equal(isValidWorkItemStatus("BUG", "Reopened"), true);
  assert.equal(canTransitionWorkItem("TICKET", "Open", "In Progress"), true);
  assert.equal(canTransitionWorkItem("REQUEST", "Submitted", "Approved"), true);
  assert.equal(canTransitionWorkItem("BUG", "Retested", "Reopened"), true);
  assert.equal(canTransitionWorkItem("TICKET", "Open", "Closed"), false);
  assert.equal(canTransitionWorkItem("BUG", "New", "Closed"), false);
});
