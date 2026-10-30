import { Router, type IRouter } from "express";
import { pool } from "@workspace/db";
import { requireAuth } from "../middlewares/auth";
import { emitToAll } from "../lib/realtime";

const router: IRouter = Router();

type DbRow = Record<string, unknown>;

function asString(value: unknown, fallback = "") {
  if (value === null || value === undefined) return fallback;
  return String(value);
}

function asNumber(value: unknown, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function asDateString(value: unknown) {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
}

function formatEvent(row: DbRow) {
  const startsAt = row.starts_at instanceof Date ? row.starts_at : new Date(String(row.starts_at));
  const timeStr = !Number.isNaN(startsAt.getTime()) ? startsAt.toTimeString().slice(0, 5) : "";

  return {
    id: String(row.id),
    title: asString(row.title),
    type: asString(row.event_type, "Meeting"),
    date: asDateString(row.starts_at),
    time: timeStr,
    session: asString(row.session),
    description: asString(row.description),
    location: asString(row.location),
    meetingLink: asString(row.meeting_link),
    meetingId: asString(row.meeting_id),
    priority: asString(row.priority, "Medium"),
    assignedMembers: Array.isArray(row.assigned_members) ? (row.assigned_members as string[]) : [],
  };
}

// GET /events: List all calendar events
router.get("/events", requireAuth, async (req, res): Promise<void> => {
  try {
    const result = await pool.query<DbRow>(`
      SELECT id, title, event_type, starts_at, ends_at, description,
             location, meeting_link, meeting_id, priority, session, assigned_members
      FROM events
      ORDER BY starts_at ASC
    `);

    res.json({ events: result.rows.map(formatEvent) });
  } catch (error) {
    req.log?.error({ err: error }, "Failed to load events");
    res.status(500).json({ error: "Unable to load events." });
  }
});

// POST /events: Create an event with multi-member assignment
router.post("/events", requireAuth, async (req, res): Promise<void> => {
  const title = asString(req.body?.title).trim();
  const type = asString(req.body?.type, "Meeting").trim();
  const date = asString(req.body?.date).trim();
  const time = asString(req.body?.time, "09:00").trim();
  const session = asString(req.body?.session).trim();
  const description = asString(req.body?.description).trim();
  const location = asString(req.body?.location).trim();
  const meetingLink = asString(req.body?.meetingLink).trim();
  const meetingId = asString(req.body?.meetingId).trim();
  const priority = asString(req.body?.priority, "Medium").trim();
  const assignedMembers = Array.isArray(req.body?.assignedMembers)
    ? req.body.assignedMembers.map(String).map((m: string) => m.trim()).filter(Boolean)
    : [];

  if (!title) {
    res.status(400).json({ error: "Title is required." });
    return;
  }
  if (!date) {
    res.status(400).json({ error: "Date is required." });
    return;
  }

  const startsAt = new Date(`${date}T${time.length === 5 ? time + ":00" : time}`);
  const validStartsAt = Number.isNaN(startsAt.getTime()) ? new Date() : startsAt;
  const endsAt = new Date(validStartsAt.getTime() + 60 * 60 * 1000);

  try {
    const insertResult = await pool.query<DbRow>(`
      INSERT INTO events (
        title, event_type, starts_at, ends_at, description,
        location, meeting_link, meeting_id, priority, session, assigned_members, created_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      RETURNING id, title, event_type, starts_at, ends_at, description,
                location, meeting_link, meeting_id, priority, session, assigned_members
    `, [
      title, type, validStartsAt, endsAt, description,
      location, meetingLink, meetingId, priority, session, assignedMembers, req.authUser!.userId,
    ]);

    const created = formatEvent(insertResult.rows[0]);
    emitToAll("event_created", { event: created });

    res.status(201).json({ event: created });
  } catch (error) {
    req.log?.error({ err: error }, "Failed to create event");
    res.status(500).json({ error: "Unable to create event." });
  }
});

// PATCH /events/:id & PUT /events/:id: Update an event
async function handleUpdateEvent(req: any, res: any): Promise<void> {
  const eventId = asNumber(req.params.id);
  if (!eventId) {
    res.status(400).json({ error: "Invalid event ID." });
    return;
  }

  try {
    const existing = await pool.query<DbRow>("SELECT * FROM events WHERE id = $1", [eventId]);
    if (!existing.rows[0]) {
      res.status(404).json({ error: "Event not found." });
      return;
    }

    const current = existing.rows[0];
    const title = req.body?.title !== undefined ? asString(req.body.title).trim() : asString(current.title);
    const type = req.body?.type !== undefined ? asString(req.body.type).trim() : asString(current.event_type);
    const date = req.body?.date !== undefined ? asString(req.body.date).trim() : asDateString(current.starts_at);
    const time = req.body?.time !== undefined ? asString(req.body.time).trim() : "";
    const session = req.body?.session !== undefined ? asString(req.body.session).trim() : asString(current.session);
    const description = req.body?.description !== undefined ? asString(req.body.description).trim() : asString(current.description);
    const location = req.body?.location !== undefined ? asString(req.body.location).trim() : asString(current.location);
    const meetingLink = req.body?.meetingLink !== undefined ? asString(req.body.meetingLink).trim() : asString(current.meeting_link);
    const meetingId = req.body?.meetingId !== undefined ? asString(req.body.meetingId).trim() : asString(current.meeting_id);
    const priority = req.body?.priority !== undefined ? asString(req.body.priority).trim() : asString(current.priority);
    const assignedMembers = req.body?.assignedMembers !== undefined && Array.isArray(req.body.assignedMembers)
      ? req.body.assignedMembers.map(String).map((m: string) => m.trim()).filter(Boolean)
      : (Array.isArray(current.assigned_members) ? (current.assigned_members as string[]) : []);

    let startsAt = current.starts_at instanceof Date ? current.starts_at : new Date(String(current.starts_at));
    if (date) {
      const timePart = time || (startsAt ? startsAt.toTimeString().slice(0, 5) : "09:00");
      const parsed = new Date(`${date}T${timePart.length === 5 ? timePart + ":00" : timePart}`);
      if (!Number.isNaN(parsed.getTime())) {
        startsAt = parsed;
      }
    }
    const endsAt = new Date(startsAt.getTime() + 60 * 60 * 1000);

    const updateResult = await pool.query<DbRow>(`
      UPDATE events
      SET title = $1, event_type = $2, starts_at = $3, ends_at = $4, description = $5,
          location = $6, meeting_link = $7, meeting_id = $8, priority = $9, session = $10,
          assigned_members = $11, updated_at = NOW()
      WHERE id = $12
      RETURNING id, title, event_type, starts_at, ends_at, description,
                location, meeting_link, meeting_id, priority, session, assigned_members
    `, [
      title, type, startsAt, endsAt, description,
      location, meetingLink, meetingId, priority, session, assignedMembers, eventId,
    ]);

    const updated = formatEvent(updateResult.rows[0]);
    emitToAll("event_updated", { event: updated });

    res.json({ event: updated });
  } catch (error) {
    req.log?.error({ err: error }, "Failed to update event");
    res.status(500).json({ error: "Unable to update event." });
  }
}

router.patch("/events/:id", requireAuth, handleUpdateEvent);
router.put("/events/:id", requireAuth, handleUpdateEvent);

// DELETE /events/:id: Delete an event
router.delete("/events/:id", requireAuth, async (req, res): Promise<void> => {
  const eventId = asNumber(req.params.id);
  if (!eventId) {
    res.status(400).json({ error: "Invalid event ID." });
    return;
  }

  try {
    const result = await pool.query("DELETE FROM events WHERE id = $1 RETURNING id", [eventId]);
    if (!result.rows[0]) {
      res.status(404).json({ error: "Event not found." });
      return;
    }

    emitToAll("event_deleted", { id: String(eventId) });
    res.json({ success: true, message: "Event deleted successfully." });
  } catch (error) {
    req.log?.error({ err: error }, "Failed to delete event");
    res.status(500).json({ error: "Unable to delete event." });
  }
});

export default router;
