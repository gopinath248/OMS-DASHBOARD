import { pool } from "@workspace/db";

export interface LeaveCalculationResult {
  duration: number;
  workingDays: number;
  holidaysCount: number;
  weekendDaysCount: number;
  holidayNames: string[];
}

export interface EmployeeLeaveBalance {
  totalEntitlement: number;
  availed: number;
  pending: number;
  available: number;
}

/**
 * Checks if a given date is Sunday (weekly off).
 */
export function isWeeklyOff(date: Date): boolean {
  return date.getDay() === 0; // Sunday
}

/**
 * Calculates working duration for leave accounting for weekends and holidays.
 */
export async function calculateLeaveDuration(
  startDateStr: string,
  endDateStr: string,
  halfDay = false,
  excludeHolidaysAndWeekends = true
): Promise<LeaveCalculationResult> {
  const start = new Date(startDateStr);
  const end = new Date(endDateStr);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return {
      duration: 0,
      workingDays: 0,
      holidaysCount: 0,
      weekendDaysCount: 0,
      holidayNames: [],
    };
  }

  // Single day half-day check
  if (startDateStr === endDateStr && halfDay) {
    return {
      duration: 0.5,
      workingDays: 1,
      holidaysCount: 0,
      weekendDaysCount: 0,
      holidayNames: [],
    };
  }

  // Fetch holidays in range
  const holidaysResult = await pool.query<{ holiday_date: string; name: string }>(`
    SELECT holiday_date::text, name
    FROM holidays
    WHERE holiday_date >= $1 AND holiday_date <= $2
  `, [startDateStr, endDateStr]);

  const holidayMap = new Map<string, string>();
  for (const h of holidaysResult.rows) {
    const dStr = String(h.holiday_date).slice(0, 10);
    holidayMap.set(dStr, h.name);
  }

  let workingDays = 0;
  let holidaysCount = 0;
  let weekendDaysCount = 0;
  const holidayNames: string[] = [];

  const current = new Date(start);
  while (current <= end) {
    const dateStr = current.toISOString().slice(0, 10);
    const isSun = isWeeklyOff(current);
    const holidayName = holidayMap.get(dateStr);

    if (excludeHolidaysAndWeekends && isSun) {
      weekendDaysCount++;
    } else if (excludeHolidaysAndWeekends && holidayName) {
      holidaysCount++;
      holidayNames.push(holidayName);
    } else {
      workingDays++;
    }

    current.setDate(current.getDate() + 1);
  }

  let duration = workingDays;
  if (startDateStr === endDateStr && halfDay) {
    duration = 0.5;
  }

  return {
    duration: Math.max(duration, 0.5),
    workingDays,
    holidaysCount,
    weekendDaysCount,
    holidayNames,
  };
}

/**
 * Checks for overlapping active leave requests.
 */
export async function checkOverlappingLeave(
  userId: string,
  startDateStr: string,
  endDateStr: string,
  excludeRequestId?: number
): Promise<{ hasOverlap: boolean; overlappingId?: number }> {
  let query = `
    SELECT id FROM leave_requests
    WHERE user_id = $1
      AND status IN ('Pending', 'Approved')
      AND start_date <= $3
      AND end_date >= $2
  `;
  const params: unknown[] = [userId, startDateStr, endDateStr];

  if (excludeRequestId) {
    query += ` AND id <> $4`;
    params.push(excludeRequestId);
  }

  query += ` LIMIT 1`;

  const result = await pool.query<{ id: number }>(query, params);
  if (result.rows[0]) {
    return { hasOverlap: true, overlappingId: result.rows[0].id };
  }
  return { hasOverlap: false };
}

/**
 * Calculates leave balance (total entitlement, availed, pending, available).
 */
export async function getEmployeeLeaveBalance(userId: string): Promise<EmployeeLeaveBalance> {
  const entitlementRes = await pool.query<{ total_entitlement: string }>(`
    SELECT total_entitlement FROM employee_leave_entitlements
    WHERE user_id = $1
    LIMIT 1
  `, [userId]);

  const totalEntitlement = entitlementRes.rows[0]
    ? Number(entitlementRes.rows[0].total_entitlement)
    : 24.0;

  const usageRes = await pool.query<{
    availed: string | null;
    pending: string | null;
  }>(`
    SELECT
      COALESCE(SUM(CASE WHEN status = 'Approved' THEN duration ELSE 0 END), 0) AS availed,
      COALESCE(SUM(CASE WHEN status = 'Pending' THEN duration ELSE 0 END), 0) AS pending
    FROM leave_requests
    WHERE user_id = $1
  `, [userId]);

  const availed = Number(usageRes.rows[0]?.availed ?? 0);
  const pending = Number(usageRes.rows[0]?.pending ?? 0);
  const available = Math.max(0, Number((totalEntitlement - availed).toFixed(2)));

  return {
    totalEntitlement,
    availed,
    pending,
    available,
  };
}

