import { randomUUID } from "node:crypto";
import { Router, type IRouter, type Request, type Response } from "express";
import { pool } from "@workspace/db";
import { requireAuth } from "../middlewares/auth";
import { calendarDatesForSchedule, isValidCalendarDate, isValidCalendarTime, type RecurrenceFrequency } from "../lib/calendar-events";
import { emitToAll } from "../lib/realtime";

const router: IRouter = Router();

type DbRow = Record<string, unknown>;
type Queryable = Pick<typeof pool, "query">;

type EventInput = {
  title: string;
  type: string;
  date: string;
  endDate: string;
  time: string;
  endTime: string;
  description: string;
  location: string;
  meetingLink: string;
  meetingId: string;
  priority: string;
  session: string;
  assignedMembers: string[];
  projectId: number | null;
  sprintId: number | null;
  recurrenceFrequency: RecurrenceFrequency;
  recurrenceDays: number[];
};

class EventInputError extends Error {
  constructor(message: string, readonly statusCode = 400) {
    super(message);
  }
}

function asString(value: unknown, fallback = "") {
  if (value === null || value === undefined) return fallback;
  return String(value);
}

function asDateString(value: unknown) {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
}

function dateOnly(value: unknown) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return asDateString(value);
}

function timeFromTimestamp(value: unknown) {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(11, 16);
}

function formatEvent(row: DbRow) {
  const date = asString(row.event_date) || asDateString(row.starts_at);
  const startTime = asString(row.event_time) || timeFromTimestamp(row.starts_at);
  const endTime = asString(row.event_end_time) || timeFromTimestamp(row.ends_at);
  const seriesId = row.series_id ? asString(row.series_id) : "";

  return {
    id: asString(row.id),
    title: asString(row.title),
    type: asString(row.event_type, "Meeting"),
    date,
    endDate: date,
    time: startTime,
    endTime,
    session: asString(row.session),
    description: asString(row.description),
    location: asString(row.location),
    meetingLink: asString(row.meeting_link),
    meetingId: asString(row.meeting_id),
    priority: asString(row.priority, "Medium"),
    assignedMembers: Array.isArray(row.assigned_members) ? row.assigned_members.map(String) : [],
    projectId: row.project_id === null || row.project_id === undefined ? "" : asString(row.project_id),
    projectName: asString(row.project_name),
    sprintId: row.sprint_id === null || row.sprint_id === undefined ? "" : asString(row.sprint_id),
    sprintName: asString(row.sprint_name),
    seriesId,
    isRecurring: Boolean(seriesId),
    seriesStartDate: dateOnly(row.series_start_date),
    seriesEndDate: dateOnly(row.series_end_date),
    recurrenceFrequency: asString(row.recurrence_frequency, "NONE") as RecurrenceFrequency,
    recurrenceDays: Array.isArray(row.recurrence_days) ? row.recurrence_days.map(Number) : [],
  };
}

const EVENT_SELECT = `
  SELECT e.id, e.title, e.event_type, e.starts_at, e.ends_at,
         to_char(e.starts_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS event_date,
         to_char(e.starts_at AT TIME ZONE 'UTC', 'HH24:MI') AS event_time,
         to_char(e.ends_at AT TIME ZONE 'UTC', 'HH24:MI') AS event_end_time,
         e.description, e.location, e.meeting_link, e.meeting_id, e.priority, e.session,
         e.assigned_members, e.project_id, p.name AS project_name, e.sprint_id, s.name AS sprint_name,
         e.series_id, e.series_start_date, e.series_end_date, e.recurrence_frequency,
         e.recurrence_days
  FROM events e
  LEFT JOIN projects p ON p.id = e.project_id
  LEFT JOIN sprints s ON s.id = e.sprint_id
`;

function positiveId(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function currentDate(row: DbRow) {
  return dateOnly(row.occurrence_date) || asDateString(row.starts_at);
}

function currentTime(row: DbRow) {
  return timeFromTimestamp(row.starts_at) || "09:00";
}

function currentEndTime(row: DbRow) {
  return timeFromTimestamp(row.ends_at) || "10:00";
}

function readEventInput(body: Record<string, unknown>, current?: DbRow): EventInput {
  const date = asString(body.date ?? body.startDate, current ? currentDate(current) : "");
  const endDate = asString(body.endDate, current ? dateOnly(current.series_end_date) || date : date);
  const time = asString(body.time ?? body.startTime, current ? currentTime(current) : "09:00");
  const endTime = asString(body.endTime, current ? currentEndTime(current) : "10:00");
  const rawFrequency = asString(
    body.recurrenceFrequency,
    current ? asString(current.recurrence_frequency, "NONE") : "NONE",
  ).toUpperCase();
  const recurrenceFrequency = rawFrequency as RecurrenceFrequency;
  const rawDays = Array.isArray(body.recurrenceDays)
    ? body.recurrenceDays
    : Array.isArray(current?.recurrence_days) ? current.recurrence_days : [];

  return {
    title: asString(body.title, current ? asString(current.title) : "").trim(),
    type: asString(body.type, current ? asString(current.event_type, "Meeting") : "Meeting").trim(),
    date,
    endDate,
    time,
    endTime,
    description: asString(body.description, current ? asString(current.description) : "").trim(),
    location: asString(body.location, current ? asString(current.location) : "").trim(),
    meetingLink: asString(body.meetingLink, current ? asString(current.meeting_link) : "").trim(),
    meetingId: asString(body.meetingId, current ? asString(current.meeting_id) : "").trim(),
    priority: asString(body.priority, current ? asString(current.priority, "Medium") : "Medium").trim(),
    session: asString(body.session, current ? asString(current.session) : "").trim(),
    assignedMembers: Array.isArray(body.assignedMembers)
      ? [...new Set(body.assignedMembers.map(String).map(member => member.trim()).filter(Boolean))]
      : Array.isArray(current?.assigned_members)
        ? [...new Set((current.assigned_members as unknown[]).map(String))]
        : [],
    projectId: body.projectId === undefined && current ? positiveId(current.project_id) : positiveId(body.projectId),
    sprintId: body.sprintId === undefined && current ? positiveId(current.sprint_id) : positiveId(body.sprintId),
    recurrenceFrequency,
    recurrenceDays: [...new Set(rawDays.map(Number))],
  };
}

function validateEventInput(input: EventInput) {
  if (!input.title) throw new EventInputError("Title is required.");
  if (!isValidCalendarDate(input.date) || !isValidCalendarDate(input.endDate)) {
    throw new EventInputError("Meeting start and end dates must be valid.");
  }
  if (input.endDate < input.date) throw new EventInputError("Meeting end date cannot be earlier than its start date.");
  if (!isValidCalendarTime(input.time) || !isValidCalendarTime(input.endTime)) {
    throw new EventInputError("Meeting start and end times must be valid.");
  }
  if (input.endTime <= input.time) throw new EventInputError("Meeting end time must be after its start time.");
  if (!input.session) input.session = Number(input.time.slice(0, 2)) < 12 ? "Forenoon" : "Afternoon";
  if (input.type === "Sprint Meeting" && (!input.projectId || !input.sprintId)) {
    throw new EventInputError("Select a project and sprint for a sprint meeting.");
  }
  try {
    calendarDatesForSchedule(input.date, input.endDate, input.recurrenceFrequency, input.recurrenceDays);
  } catch (error) {
    if (error instanceof RangeError) throw new EventInputError(error.message);
    throw error;
  }
}

async function validateProjectAndSprint(
  db: Queryable,
  input: EventInput,
  userId: string,
  role: string,
) {
  if (input.projectId) {
    const project = await db.query<{ id: number }>("SELECT id FROM projects WHERE id = $1", [input.projectId]);
    if (!project.rows[0]) throw new EventInputError("The selected project does not exist.");
    if (!["SUPER_ADMIN", "ADMIN", "HR", "MANAGER"].includes(role)) {
      const membership = await db.query<{ count: number }>(
        "SELECT count(*)::int AS count FROM project_members WHERE project_id = $1 AND user_id = $2",
        [input.projectId, userId],
      );
      if (!membership.rows[0]?.count) throw new EventInputError("You do not have access to this project.", 403);
    }
  }

  if (!input.sprintId) return;
  if (!input.projectId) throw new EventInputError("Select a project for the chosen sprint.");

  const sprintResult = await db.query<DbRow>(
    "SELECT id, project_id, start_date, end_date FROM sprints WHERE id = $1",
    [input.sprintId],
  );
  const sprint = sprintResult.rows[0];
  if (!sprint || Number(sprint.project_id) !== input.projectId) {
    throw new EventInputError("The selected sprint does not belong to this project.");
  }

  const sprintStart = dateOnly(sprint.start_date);
  const sprintEnd = dateOnly(sprint.end_date);
  if (sprintStart && input.date < sprintStart) {
    throw new EventInputError("Meeting start date must be within the selected sprint.");
  }
  if (sprintEnd && input.endDate > sprintEnd) {
    throw new EventInputError("Meeting end date must be within the selected sprint.");
  }

  const participantResult = await db.query<{ full_name: string }>(`
    SELECT DISTINCT u.full_name
    FROM tasks t
    JOIN users u ON u.user_id = t.assigned_to
    WHERE t.project_id = $1
      AND t.sprint_id = $2
      AND u.role::text = 'EMPLOYEE'
  `, [input.projectId, input.sprintId]);
  const assignedEmployees = new Set(participantResult.rows.map(row => row.full_name));
  if (input.assignedMembers.some(member => !assignedEmployees.has(member))) {
    throw new EventInputError("Sprint meeting participants must be employees assigned to the selected sprint.");
  }
}

async function rejectDuplicateSchedule(
  db: Queryable,
  input: EventInput,
  dates: string[],
  excludeEventId: number | null = null,
  excludeSeriesId: string | null = null,
) {
  const key = [input.projectId ?? "", input.sprintId ?? "", input.type.toLowerCase(), input.title.toLowerCase(), input.time].join(":");
  await db.query("SELECT pg_advisory_xact_lock(hashtext($1))", [key]);
  const duplicate = await db.query<{ id: number }>(`
    SELECT id
    FROM events
    WHERE lower(title) = lower($1)
      AND event_type = $2
      AND project_id IS NOT DISTINCT FROM $3
      AND sprint_id IS NOT DISTINCT FROM $4
      AND COALESCE(occurrence_date::text, to_char(starts_at AT TIME ZONE 'UTC', 'YYYY-MM-DD')) = ANY($5::text[])
      AND to_char(starts_at AT TIME ZONE 'UTC', 'HH24:MI') = $6
      AND ($7::integer IS NULL OR id <> $7)
      AND ($8::uuid IS NULL OR series_id IS DISTINCT FROM $8::uuid)
    LIMIT 1
  `, [input.title, input.type, input.projectId, input.sprintId, dates, input.time, excludeEventId, excludeSeriesId]);
  if (duplicate.rows[0]) {
    throw new EventInputError("A matching meeting already exists on one or more selected dates.", 409);
  }
}

async function loadEvent(db: Queryable, eventId: number) {
  const result = await db.query<DbRow>(`${EVENT_SELECT} WHERE e.id = $1`, [eventId]);
  return result.rows[0] ?? null;
}

async function saveOccurrences(
  db: Queryable,
  input: EventInput,
  occurrenceDates: string[],
  seriesId: string | null,
  createdBy: string,
) {
  const eventIds: number[] = [];
  for (const date of occurrenceDates) {
    const result = await db.query<{ id: number }>(`
      INSERT INTO events (
        title, event_type, starts_at, ends_at, description, location, meeting_link, meeting_id,
        priority, session, assigned_members, created_by, project_id, sprint_id,
        series_id, series_start_date, series_end_date, occurrence_date,
        recurrence_frequency, recurrence_days
      )
      VALUES (
        $1, $2, ($3::date + $4::time) AT TIME ZONE 'UTC',
        ($3::date + $5::time) AT TIME ZONE 'UTC',
        $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $3, $19, $20
      )
      ON CONFLICT (series_id, occurrence_date) WHERE series_id IS NOT NULL
      DO UPDATE SET
        title = EXCLUDED.title,
        event_type = EXCLUDED.event_type,
        starts_at = EXCLUDED.starts_at,
        ends_at = EXCLUDED.ends_at,
        description = EXCLUDED.description,
        location = EXCLUDED.location,
        meeting_link = EXCLUDED.meeting_link,
        meeting_id = EXCLUDED.meeting_id,
        priority = EXCLUDED.priority,
        session = EXCLUDED.session,
        assigned_members = EXCLUDED.assigned_members,
        project_id = EXCLUDED.project_id,
        sprint_id = EXCLUDED.sprint_id,
        series_start_date = EXCLUDED.series_start_date,
        series_end_date = EXCLUDED.series_end_date,
        recurrence_frequency = EXCLUDED.recurrence_frequency,
        recurrence_days = EXCLUDED.recurrence_days,
        updated_at = NOW()
      RETURNING id
    `, [
      input.title, input.type, date, input.time, input.endTime,
      input.description, input.location || null, input.meetingLink || null, input.meetingId || null,
      input.priority, input.session, input.assignedMembers, createdBy, input.projectId, input.sprintId,
      seriesId, seriesId ? input.date : null, seriesId ? input.endDate : null,
      seriesId ? input.recurrenceFrequency : null, seriesId ? input.recurrenceDays : [],
    ]);
    eventIds.push(result.rows[0].id);
  }

  if (seriesId) {
    await db.query(
      "DELETE FROM events WHERE series_id = $1 AND NOT (occurrence_date = ANY($2::date[]))",
      [seriesId, occurrenceDates],
    );
  }
  return eventIds;
}

async function getEventsByIds(db: Queryable, eventIds: number[]) {
  if (eventIds.length === 0) return [];
  const result = await db.query<DbRow>(`${EVENT_SELECT} WHERE e.id = ANY($1::integer[]) ORDER BY e.starts_at`, [eventIds]);
  return result.rows.map(formatEvent);
}

function reportEventError(req: Request, res: Response, error: unknown, operation: string) {
  if (error instanceof EventInputError) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  if ((error as { code?: string })?.code === "23505") {
    res.status(409).json({ error: "A meeting already exists for one of the selected dates in this series." });
    return;
  }
  req.log?.error({ err: error }, operation);
  res.status(500).json({ error: "Unable to save calendar event." });
}

router.get("/events", requireAuth, async (req, res): Promise<void> => {
  try {
    const result = await pool.query<DbRow>(`${EVENT_SELECT} ORDER BY e.starts_at ASC, e.id ASC`);
    res.json({ events: result.rows.map(formatEvent) });
  } catch (error) {
    req.log?.error({ err: error }, "Failed to load events");
    res.status(500).json({ error: "Unable to load events." });
  }
});

router.post("/events", requireAuth, async (req, res): Promise<void> => {
  const input = readEventInput((req.body ?? {}) as Record<string, unknown>);
  try {
    validateEventInput(input);
  } catch (error) {
    reportEventError(req, res, error, "Failed to create event");
    return;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await validateProjectAndSprint(client, input, req.authUser!.userId, req.authUser!.role);
    const dates = calendarDatesForSchedule(input.date, input.endDate, input.recurrenceFrequency, input.recurrenceDays);
    await rejectDuplicateSchedule(client, input, dates);
    const seriesId = input.recurrenceFrequency === "NONE" ? null : randomUUID();
    const eventIds = await saveOccurrences(client, input, dates, seriesId, req.authUser!.userId);
    const created = await getEventsByIds(client, eventIds);
    await client.query("COMMIT");

    created.forEach(event => emitToAll("event_created", { event }));
    res.status(201).json(seriesId ? { events: created } : { event: created[0] });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    reportEventError(req, res, error, "Failed to create event");
  } finally {
    client.release();
  }
});

async function handleUpdateEvent(req: Request, res: Response): Promise<void> {
  const eventId = Number(req.params.id);
  if (!Number.isInteger(eventId) || eventId <= 0) {
    res.status(400).json({ error: "Invalid event ID." });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const existing = await client.query<DbRow>("SELECT * FROM events WHERE id = $1 FOR UPDATE", [eventId]);
    const current = existing.rows[0];
    if (!current) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Event not found." });
      return;
    }

    const input = readEventInput((req.body ?? {}) as Record<string, unknown>, current);
    validateEventInput(input);
    await validateProjectAndSprint(client, input, req.authUser!.userId, req.authUser!.role);

    const seriesId = current.series_id ? asString(current.series_id) : null;
    const updateSeries = req.body?.scope === "series";
    if (updateSeries && !seriesId) {
      throw new EventInputError("This event is not part of a recurring series.");
    }
    const dates = calendarDatesForSchedule(input.date, input.endDate, input.recurrenceFrequency, input.recurrenceDays);
    await rejectDuplicateSchedule(
      client,
      input,
      dates,
      updateSeries ? null : eventId,
      updateSeries ? seriesId : null,
    );

    if (updateSeries && seriesId) {
      const occurrenceSeriesId = input.recurrenceFrequency === "NONE" ? null : seriesId;
      if (!occurrenceSeriesId) {
        await client.query("DELETE FROM events WHERE series_id = $1", [seriesId]);
      }
      const eventIds = await saveOccurrences(client, input, dates, occurrenceSeriesId, asString(current.created_by));
      const events = await getEventsByIds(client, eventIds);
      await client.query("COMMIT");
      events.forEach(event => emitToAll("event_updated", { event }));
      res.json({ events });
      return;
    }

    const result = await client.query<{ id: number }>(`
      UPDATE events
      SET title = $1,
          event_type = $2,
          starts_at = ($3::date + $4::time) AT TIME ZONE 'UTC',
          ends_at = ($3::date + $5::time) AT TIME ZONE 'UTC',
          occurrence_date = $3,
          description = $6,
          location = $7,
          meeting_link = $8,
          meeting_id = $9,
          priority = $10,
          session = $11,
          assigned_members = $12,
          project_id = $13,
          sprint_id = $14,
          series_id = NULL,
          series_start_date = NULL,
          series_end_date = NULL,
          recurrence_frequency = NULL,
          recurrence_days = ARRAY[]::INTEGER[],
          updated_at = NOW()
      WHERE id = $15
      RETURNING id
    `, [
      input.title, input.type, input.date, input.time, input.endTime,
      input.description, input.location || null, input.meetingLink || null, input.meetingId || null,
      input.priority, input.session, input.assignedMembers, input.projectId, input.sprintId, eventId,
    ]);
    const updated = result.rows[0] ? await loadEvent(client, result.rows[0].id) : null;
    if (!updated) throw new Error("Updated event could not be loaded.");
    await client.query("COMMIT");

    const event = formatEvent(updated);
    emitToAll("event_updated", { event });
    res.json({ event });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    reportEventError(req, res, error, "Failed to update event");
  } finally {
    client.release();
  }
}

router.patch("/events/:id", requireAuth, handleUpdateEvent);
router.put("/events/:id", requireAuth, handleUpdateEvent);

router.delete("/events/:id", requireAuth, async (req, res): Promise<void> => {
  const eventId = Number(req.params.id);
  if (!Number.isInteger(eventId) || eventId <= 0) {
    res.status(400).json({ error: "Invalid event ID." });
    return;
  }

  try {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const current = await client.query<{ id: number; series_id: string | null }>(
        "SELECT id, series_id FROM events WHERE id = $1 FOR UPDATE",
        [eventId],
      );
      if (!current.rows[0]) {
        await client.query("ROLLBACK");
        res.status(404).json({ error: "Event not found." });
        return;
      }

      const seriesId = req.query.scope === "series" ? current.rows[0].series_id : null;
      if (req.query.scope === "series" && !seriesId) {
        await client.query("ROLLBACK");
        res.status(400).json({ error: "This event is not part of a recurring series." });
        return;
      }
      const removed = seriesId
        ? await client.query<{ id: number }>("DELETE FROM events WHERE series_id = $1 RETURNING id", [seriesId])
        : await client.query<{ id: number }>("DELETE FROM events WHERE id = $1 RETURNING id", [eventId]);
      await client.query("COMMIT");

      removed.rows.forEach(row => emitToAll("event_deleted", { id: String(row.id) }));
      res.json({ success: true, deletedIds: removed.rows.map(row => String(row.id)) });
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    req.log?.error({ err: error }, "Failed to delete event");
    res.status(500).json({ error: "Unable to delete event." });
  }
});

export default router;
