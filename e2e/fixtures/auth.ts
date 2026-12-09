import fs from "node:fs";
import path from "node:path";
import { test as base } from "@playwright/test";

export const roleEmails = {
  requester: "requester@rcwheels.test",
  mechanic1: "mechanic1@rcwheels.test",
  mechanic2: "mechanic2@rcwheels.test",
  requisition_approver: "approver@rcwheels.test",
  depthead: "depthead@rcwheels.test",
  inventory_custodian: "custodian@rcwheels.test",
  inventory_manager: "invmanager@rcwheels.test",
  purchasing_staff: "purchasing@rcwheels.test",
  accounting_associate: "accounting@rcwheels.test",
  delivery_operations: "delivery@rcwheels.test",
  system_administrator: "admin@rcwheels.test",
} as const;

export type SeededRole = keyof typeof roleEmails;

export const seededRoles = Object.keys(roleEmails) as SeededRole[];

const authDir = path.resolve(process.cwd(), "e2e/.auth");

export function roleStatePath(role: SeededRole): string {
  return path.join(authDir, `${role}.json`);
}

export function roleState(role: SeededRole) {
  const filePath = roleStatePath(role);
  return fs.existsSync(filePath) ? filePath : { cookies: [], origins: [] };
}

export function hasRoleSession(role: SeededRole): boolean {
  return fs.existsSync(roleStatePath(role));
}

export const test = base;
export { expect } from "@playwright/test";
