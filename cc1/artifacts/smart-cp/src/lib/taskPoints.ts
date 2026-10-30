const TICKET_POINTS_BY_PRIORITY: Record<string, number> = {
  Critical: 8,
  High: 5,
  Medium: 3,
  Low: 1,
};

export function ticketPointsForPriority(priority: string) {
  return TICKET_POINTS_BY_PRIORITY[priority] ?? 3;
}
