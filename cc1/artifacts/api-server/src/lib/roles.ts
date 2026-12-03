import type { UserRole } from "@workspace/db";

export function roleHasAccess(role: UserRole, allowedRoles: readonly UserRole[]): boolean {
  return allowedRoles.includes(role) || (role === "SUPER_ADMIN" && allowedRoles.includes("ADMIN"));
}

export function isAdminRole(role: UserRole): boolean {
  return role === "ADMIN" || role === "SUPER_ADMIN";
}
