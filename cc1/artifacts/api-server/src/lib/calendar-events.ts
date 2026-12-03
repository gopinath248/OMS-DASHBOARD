export type RecurrenceFrequency = "NONE" | "WEEKDAYS" | "CUSTOM";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const MAX_SCHEDULE_DAYS = 366;

export function isValidCalendarDate(value: string) {
  if (!DATE_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isValidCalendarTime(value: string) {
  return TIME_PATTERN.test(value);
}

export function calendarDatesForSchedule(
  startDate: string,
  endDate: string,
  frequency: RecurrenceFrequency,
  selectedDays: readonly number[],
) {
  if (!isValidCalendarDate(startDate) || !isValidCalendarDate(endDate)) {
    throw new RangeError("Meeting start and end dates must be valid calendar dates.");
  }
  if (endDate < startDate) {
    throw new RangeError("Meeting end date cannot be earlier than its start date.");
  }
  if (frequency !== "NONE" && frequency !== "WEEKDAYS" && frequency !== "CUSTOM") {
    throw new RangeError("Select a valid recurrence frequency.");
  }

  const days = frequency === "WEEKDAYS"
    ? [1, 2, 3, 4, 5]
    : frequency === "CUSTOM"
      ? [...new Set(selectedDays)]
      : [];
  if (frequency === "CUSTOM" && (days.length === 0 || days.some(day => !Number.isInteger(day) || day < 0 || day > 6))) {
    throw new RangeError("Select at least one valid working day.");
  }

  const start = new Date(`${startDate}T00:00:00.000Z`);
  const end = new Date(`${endDate}T00:00:00.000Z`);
  const span = Math.floor((end.getTime() - start.getTime()) / 86_400_000);
  if (span >= MAX_SCHEDULE_DAYS) {
    throw new RangeError(`A meeting schedule cannot exceed ${MAX_SCHEDULE_DAYS} days.`);
  }
  if (frequency === "NONE") return [startDate];

  const dates: string[] = [];
  for (let offset = 0; offset <= span; offset += 1) {
    const date = new Date(start.getTime() + offset * 86_400_000);
    if (days.includes(date.getUTCDay())) {
      dates.push(date.toISOString().slice(0, 10));
    }
  }

  if (dates.length === 0) {
    throw new RangeError("The selected date range contains no scheduled meeting days.");
  }
  return dates;
}
