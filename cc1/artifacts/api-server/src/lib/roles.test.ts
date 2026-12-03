import assert from "node:assert/strict";
import test from "node:test";
import { isAdminRole, roleHasAccess } from "./roles";

test("Super Admin inherits Admin access without granting it to other roles", () => {
  assert.equal(roleHasAccess("SUPER_ADMIN", ["ADMIN"]), true);
  assert.equal(roleHasAccess("ADMIN", ["ADMIN"]), true);
  assert.equal(roleHasAccess("EMPLOYEE", ["ADMIN"]), false);
  assert.equal(roleHasAccess("INTERN", ["ADMIN"]), false);
  assert.equal(roleHasAccess("ADMIN", ["SUPER_ADMIN"]), false);
});

test("only Admin and Super Admin have Admin-level access", () => {
  assert.equal(isAdminRole("ADMIN"), true);
  assert.equal(isAdminRole("SUPER_ADMIN"), true);
  assert.equal(isAdminRole("EMPLOYEE"), false);
});
