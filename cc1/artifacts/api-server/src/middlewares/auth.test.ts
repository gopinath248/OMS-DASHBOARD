import assert from "node:assert/strict";
import test from "node:test";
import type { Request, Response } from "express";

if (!process.env.DATABASE_URL && !process.env.DB_PASSWORD) {
  process.env.DATABASE_URL = "postgres://test:test@127.0.0.1:5432/smart_cp";
}

const { pool } = await import("@workspace/db");
type UserRole = import("@workspace/db").UserRole;
const { requireRole } = await import("./auth");

test("requireRole authorizes against the active database role, including inheritance", async () => {
  const originalDescriptor = Object.getOwnPropertyDescriptor(pool, "query");
  let databaseRole: UserRole = "ADMIN";
  let status = "Active";

  Object.defineProperty(pool, "query", {
    configurable: true,
    value: async () => ({ rows: [{ role: databaseRole, status }] }),
  });

  const checkAccess = async (claimedRole: UserRole, allowedRoles: UserRole[]) => {
    let responseStatus = 200;
    let nextCalled = false;
    const request = {
      authUser: { userId: "TEST-USER", email: "", fullName: "", role: claimedRole },
    } as unknown as Request;
    const response = {
      status(code: number) {
        responseStatus = code;
        return this;
      },
      json() {
        return this;
      },
    } as unknown as Response;

    await requireRole(allowedRoles)(request, response, () => {
      nextCalled = true;
    });

    return { nextCalled, role: request.authUser?.role, status: responseStatus };
  };

  try {
    const spoofedSuperAdmin = await checkAccess("SUPER_ADMIN", ["SUPER_ADMIN"]);
    assert.deepEqual(spoofedSuperAdmin, { nextCalled: false, role: "ADMIN", status: 403 });

    databaseRole = "SUPER_ADMIN";
    const inheritedAdminAccess = await checkAccess("ADMIN", ["ADMIN"]);
    assert.deepEqual(inheritedAdminAccess, { nextCalled: true, role: "SUPER_ADMIN", status: 200 });

    databaseRole = "EMPLOYEE";
    const employeeDenied = await checkAccess("EMPLOYEE", ["ADMIN"]);
    assert.deepEqual(employeeDenied, { nextCalled: false, role: "EMPLOYEE", status: 403 });

    databaseRole = "ADMIN";
    status = "Inactive";
    const inactiveDenied = await checkAccess("ADMIN", ["ADMIN"]);
    assert.deepEqual(inactiveDenied, { nextCalled: false, role: "ADMIN", status: 401 });
  } finally {
    if (originalDescriptor) {
      Object.defineProperty(pool, "query", originalDescriptor);
    } else {
      Reflect.deleteProperty(pool, "query");
    }
  }
});
