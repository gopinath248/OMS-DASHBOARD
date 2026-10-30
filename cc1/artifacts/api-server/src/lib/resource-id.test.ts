import assert from "node:assert/strict";
import test from "node:test";
import { formatResourceId, resourceCodeFromId } from "./resource-id";

test("formats resource IDs with a fixed prefix and three-digit minimum", () => {
  assert.equal(formatResourceId(1n), "CCGHTS-RES-001");
  assert.equal(formatResourceId("10"), "CCGHTS-RES-010");
  assert.equal(formatResourceId("999"), "CCGHTS-RES-999");
  assert.equal(formatResourceId("1000"), "CCGHTS-RES-1000");
});

test("rejects non-positive resource ID sequences", () => {
  assert.throws(() => formatResourceId(0n), /positive integer/);
});

test("derives the matching RES code from the persisted organization resource ID", () => {
  assert.equal(resourceCodeFromId("CCGHTS-RES-001"), "RES-001");
  assert.equal(resourceCodeFromId("CCGHTS-RES-1000"), "RES-1000");
  assert.throws(() => resourceCodeFromId("EMP001"), /CCGHTS-RES/);
});
