import assert from "node:assert/strict";
import test from "node:test";
import { calendarDatesForSchedule, isValidCalendarDate, isValidCalendarTime } from "./calendar-events";

test("validates calendar dates and 24-hour times", () => {
  assert.equal(isValidCalendarDate("2026-11-04"), true);
  assert.equal(isValidCalendarDate("2026-02-30"), false);
  assert.equal(isValidCalendarTime("10:00"), true);
  assert.equal(isValidCalendarTime("24:00"), false);
});

test("generates one occurrence for a single meeting", () => {
  assert.deepEqual(calendarDatesForSchedule("2026-11-04", "2026-11-04", "NONE", []), ["2026-11-04"]);
  assert.deepEqual(calendarDatesForSchedule("2026-11-04", "2026-11-13", "NONE", []), ["2026-11-04"]);
});

test("generates weekday standups inclusively without weekend duplicates", () => {
  assert.deepEqual(
    calendarDatesForSchedule("2026-11-04", "2026-11-13", "WEEKDAYS", []),
    ["2026-11-04", "2026-11-05", "2026-11-06", "2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12", "2026-11-13"],
  );
});

test("supports explicitly selected custom working days", () => {
  assert.deepEqual(
    calendarDatesForSchedule("2026-11-07", "2026-11-09", "CUSTOM", [0, 6]),
    ["2026-11-07", "2026-11-08"],
  );
  assert.throws(() => calendarDatesForSchedule("2026-11-04", "2026-11-05", "CUSTOM", []), /at least one/);
  assert.throws(() => calendarDatesForSchedule("2026-11-07", "2026-11-08", "WEEKDAYS", []), /no scheduled meeting days/);
});

test("rejects reversed and excessively long date ranges", () => {
  assert.throws(() => calendarDatesForSchedule("2026-11-05", "2026-11-04", "WEEKDAYS", []), /earlier/);
  assert.throws(() => calendarDatesForSchedule("2026-01-01", "2027-01-02", "WEEKDAYS", []), /cannot exceed/);
});
