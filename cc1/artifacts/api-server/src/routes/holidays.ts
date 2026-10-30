import { Router, type IRouter } from "express";
import { pool } from "@workspace/db";
import { requireAuth, requireRole } from "../middlewares/auth";
import { logAuditAction } from "../lib/auditLog";
import { emitToAll } from "../lib/realtime";

const router: IRouter = Router();

type DbRow = Record<string, unknown>;

function asString(value: unknown, fallback = "") {
  if (value === null || value === undefined) return fallback;
  return String(value);
}

function asDateString(value: unknown) {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
}

function mapHoliday(row: DbRow) {
  const date = asDateString(row.holiday_date ?? row.date);
  return {
    id: String(row.id),
    name: asString(row.name),
    date,
    holidayDate: date,
    category: asString(row.category, "Company"),
    holidayType: asString(row.category, "Company"),
    description: asString(row.description),
    createdBy: asString(row.created_by),
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : asString(row.created_at),
  };
}

function formatDate(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

// Meeus/Jones/Butcher Gregorian Easter. Good Friday is used in Tamil Nadu public holidays.
function easterDate(year: number) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

function addUtcDays(date: Date, days: number) {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function generatedGovernmentHolidays(year: number) {
  const goodFriday = addUtcDays(easterDate(year), -2);
  const rows = [
    ["official-national-republic", "Republic Day", formatDate(year, 1, 26), "National Government Holiday"],
    ["official-tn-pongal", "Pongal", formatDate(year, 1, 15), "Tamil Nadu Government Holiday"],
    ["official-tn-thiruvalluvar", "Thiruvalluvar Day", formatDate(year, 1, 16), "Tamil Nadu Government Holiday"],
    ["official-tn-uzhavar", "Uzhavar Thirunal", formatDate(year, 1, 17), "Tamil Nadu Government Holiday"],
    ["official-tn-tamil-new-year", "Tamil New Year / Dr. B. R. Ambedkar Jayanti", formatDate(year, 4, 14), "Tamil Nadu Government Holiday"],
    ["official-national-may-day", "May Day", formatDate(year, 5, 1), "National Government Holiday"],
    ["official-national-independence", "Independence Day", formatDate(year, 8, 15), "National Government Holiday"],
    ["official-national-gandhi", "Gandhi Jayanti", formatDate(year, 10, 2), "National Government Holiday"],
    ["official-national-christmas", "Christmas Day", formatDate(year, 12, 25), "National Government Holiday"],
    ["official-christian-good-friday", "Good Friday", goodFriday.toISOString().slice(0, 10), "Government Holiday"],
  ];

  return rows.map(([id, name, date, category]) => ({
    id,
    name,
    date,
    holidayDate: date,
    category,
    holidayType: category,
    description: "Maintained holiday configuration. Add annual lunar-calendar holidays in the database when the official state list is published.",
    createdBy: "system",
    createdAt: null,
  }));
}

// GET /holidays - All authenticated users can view holidays
router.get("/holidays", requireAuth, async (req, res): Promise<void> => {
  try {
    const yearParam = Number(req.query.year);
    const requestedYear = Number.isInteger(yearParam) && yearParam >= 2000 && yearParam <= 2100
      ? yearParam
      : new Date().getFullYear();
    const result = await pool.query<DbRow>(`
      SELECT id, name, holiday_date, category, description, created_by, created_at
      FROM holidays
      ORDER BY holiday_date ASC
    `);

    const configured = result.rows.map(mapHoliday);
    const holidaysByDateAndName = new Map<string, ReturnType<typeof mapHoliday> | ReturnType<typeof generatedGovernmentHolidays>[number]>();
    [...generatedGovernmentHolidays(requestedYear), ...configured].forEach((holiday) => {
      const key = `${holiday.date}|${holiday.name.toLowerCase()}`;
      if (!holidaysByDateAndName.has(key)) holidaysByDateAndName.set(key, holiday);
    });

    res.json({
      holidays: [...holidaysByDateAndName.values()].sort((a, b) => a.date.localeCompare(b.date)),
      sourceNote: "Fixed-date Indian national and Tamil Nadu state holidays are generated; annual movable holidays should be maintained in the holidays table from the official list.",
    });
  } catch (error) {
    req.log?.error({ err: error }, "Failed to fetch holidays");
    res.status(500).json({ error: "Unable to load holidays." });
  }
});

// POST /holidays - Admin only
router.post("/holidays", requireAuth, requireRole(["ADMIN"]), async (req, res): Promise<void> => {
  const name = asString(req.body?.name).trim();
  const date = asString(req.body?.date ?? req.body?.holidayDate).trim();
  const category = asString(req.body?.category, "Company").trim();
  const description = asString(req.body?.description).trim();

  if (!name || !date) {
    res.status(400).json({ error: "Holiday name and date are required." });
    return;
  }

  try {
    const insertRes = await pool.query<DbRow>(`
      INSERT INTO holidays (name, holiday_date, category, description, created_by)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (holiday_date) DO UPDATE
      SET name = EXCLUDED.name,
          category = EXCLUDED.category,
          description = EXCLUDED.description,
          updated_at = NOW()
      RETURNING id, name, holiday_date, category, description, created_by, created_at
    `, [name, date, category, description, req.authUser!.userId]);

    const holiday = mapHoliday(insertRes.rows[0]);
    await logAuditAction(req.authUser!.userId, "CREATE_HOLIDAY", "holidays", holiday.id, { name, date, category });
    emitToAll("holiday_created", { holiday });

    res.status(201).json({ holiday });
  } catch (error) {
    req.log?.error({ err: error }, "Failed to create holiday");
    res.status(500).json({ error: "Unable to save holiday." });
  }
});

// PATCH /holidays/:id - Admin only
router.patch("/holidays/:id", requireAuth, requireRole(["ADMIN"]), async (req, res): Promise<void> => {
  const holidayId = Number(req.params.id);
  if (!holidayId) {
    res.status(400).json({ error: "Invalid holiday ID." });
    return;
  }

  const name = req.body?.name !== undefined ? asString(req.body.name).trim() : undefined;
  const date = req.body?.date !== undefined ? asString(req.body.date).trim() : undefined;
  const category = req.body?.category !== undefined ? asString(req.body.category).trim() : undefined;
  const description = req.body?.description !== undefined ? asString(req.body.description).trim() : undefined;

  try {
    const updateRes = await pool.query<DbRow>(`
      UPDATE holidays
      SET name = COALESCE($1, name),
          holiday_date = COALESCE($2, holiday_date),
          category = COALESCE($3, category),
          description = COALESCE($4, description),
          updated_at = NOW()
      WHERE id = $5
      RETURNING id, name, holiday_date, category, description, created_by, created_at
    `, [name, date, category, description, holidayId]);

    if (!updateRes.rows[0]) {
      res.status(404).json({ error: "Holiday not found." });
      return;
    }

    const holiday = mapHoliday(updateRes.rows[0]);
    await logAuditAction(req.authUser!.userId, "UPDATE_HOLIDAY", "holidays", String(holidayId), { name, date, category });
    emitToAll("holiday_updated", { holiday });

    res.json({ holiday });
  } catch (error) {
    req.log?.error({ err: error }, "Failed to update holiday");
    res.status(500).json({ error: "Unable to update holiday." });
  }
});

// DELETE /holidays/:id - Admin only
router.delete("/holidays/:id", requireAuth, requireRole(["ADMIN"]), async (req, res): Promise<void> => {
  const holidayId = Number(req.params.id);
  if (!holidayId) {
    res.status(400).json({ error: "Invalid holiday ID." });
    return;
  }

  try {
    const delRes = await pool.query<DbRow>("DELETE FROM holidays WHERE id = $1 RETURNING id, name", [holidayId]);
    if (!delRes.rows[0]) {
      res.status(404).json({ error: "Holiday not found." });
      return;
    }

    await logAuditAction(req.authUser!.userId, "DELETE_HOLIDAY", "holidays", String(holidayId), { name: delRes.rows[0].name });
    emitToAll("holiday_deleted", { id: String(holidayId) });

    res.json({ success: true, message: "Holiday removed." });
  } catch (error) {
    req.log?.error({ err: error }, "Failed to delete holiday");
    res.status(500).json({ error: "Unable to delete holiday." });
  }
});

export default router;

