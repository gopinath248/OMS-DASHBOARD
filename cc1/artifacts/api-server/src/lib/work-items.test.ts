import assert from "node:assert/strict";
import test from "node:test";
import { canTransitionWorkItem, formatWorkItemId, isValidWorkItemStatus } from "./work-items";

test("formats each work-item ID with the database sequence and creation month", () => {
  const createdAt = new Date("2026-10-29T12:00:00.000Z");
  assert.equal(formatWorkItemId(1, "TICKET", createdAt), "CCG-TKT-2610-001");
  assert.equal(formatWorkItemId(42, "REQUEST", createdAt), "CCG-REQ-2610-042");
  assert.equal(formatWorkItemId(7, "BUG", createdAt), "CCG-BUG-2610-007");
  assert.equal(formatWorkItemId(1234, "TASK", createdAt), "CCG-TSK-2610-1234");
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
