import assert from "node:assert/strict";
import test from "node:test";
import {
  formatStaffUserId,
  highestStaffUserIdSequence,
  normalizeStaffNamePrefix,
} from "./staff-user-id";

test("normalizes every name part and removes spacing and punctuation", () => {
  assert.equal(normalizeStaffNamePrefix("Simran M"), "SIMRANM");
  assert.equal(normalizeStaffNamePrefix("Gopi Nath P"), "GOPINATHP");
  assert.equal(normalizeStaffNamePrefix("Arun-Kumar"), "ARUNKUMAR");
  assert.equal(normalizeStaffNamePrefix("Priya S"), "PRIYAS");
});

test("formats a padded sequential ID without truncating values above 999", () => {
  assert.equal(formatStaffUserId("Simran M", 1n), "SIMRANMCCGHTS001");
  assert.equal(formatStaffUserId("Priya S", "999"), "PRIYASCCGHTS999");
  assert.equal(formatStaffUserId("Priya S", "1000"), "PRIYASCCGHTS1000");
});

test("finds the highest existing sequence for the normalized name prefix", () => {
  assert.equal(
    highestStaffUserIdSequence("Gopi Nath P", [
      "GOPINATHPCCGHTS001",
      "gopinathpccghts009",
      "GOPINATHPCCGHTS010x",
      "OTHERCCGHTS100",
    ]),
    9n,
  );
});

test("rejects names containing no letters or numbers", () => {
  assert.throws(() => formatStaffUserId("!@#$", 1n), /at least one letter or number/);
});
