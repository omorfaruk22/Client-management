import assert from "node:assert/strict";
import test from "node:test";
import { ACTIONS, MODULES, SYSTEM_ROLES, can, permissionList } from "../src/lib/permissions";

test("wildcards grant the module and everything", () => {
  assert.equal(can(["*"], "invoices.manage"), true);
  assert.equal(can(["invoices.*"], "invoices.read"), true);
  assert.equal(can(["invoices.*"], "payments.read"), false);
  assert.equal(can([], "clients.read"), false);
  assert.equal(can(undefined, "clients.read"), false);
});

test("every built-in role only uses permissions that exist in the catalogue", () => {
  const valid = new Set(MODULES.flatMap((module) => ACTIONS.map((action) => `${module.key}.${action.key}`)));
  for (const role of SYSTEM_ROLES) {
    for (const permission of role.permissions) {
      if (permission === "*") continue;
      if (permission.endsWith(".*")) {
        const module = permission.slice(0, -2);
        assert.ok(MODULES.some((item) => item.key === module), `${role.key} has unknown module ${module}`);
        continue;
      }
      assert.ok(valid.has(permission), `${role.key} has unknown permission ${permission}`);
    }
  }
});

test("permissionList matches the module × action matrix exactly", () => {
  const list = permissionList();
  assert.equal(list.length, MODULES.length * ACTIONS.length);
  assert.ok(list.includes("clients.read"));
  assert.ok(list.includes("automation.manage"));
  for (const permission of list) {
    assert.match(permission, /^[a-z]+\.[a-z]+$/, `${permission} is malformed`);
  }
});

test("super admin is unrestricted and employee is not", () => {
  const superAdmin = SYSTEM_ROLES.find((role) => role.key === "super_admin")!;
  const employee = SYSTEM_ROLES.find((role) => role.key === "employee")!;
  assert.deepEqual(superAdmin.permissions, ["*"]);
  assert.equal(can(employee.permissions, "tasks.read"), true);
  assert.equal(can(employee.permissions, "invoices.write"), false);
  assert.equal(can(employee.permissions, "users.manage"), false);
});
