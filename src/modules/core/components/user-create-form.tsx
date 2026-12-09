"use client";

import { useActionState } from "react";

import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/ui/submit-button";

import { createUserAction } from "../actions/user-management.actions";
import { appRoles, roleLabels } from "../types/role.type";
import type { UserDirectoryRow } from "../types/user.type";

export function UserCreateForm({ users }: { users: UserDirectoryRow[] }) {
  const [result, formAction] = useActionState(createUserAction, null);
  const approvers = users.filter(
    (user) => user.role === "requisition_approver" && user.isActive,
  );

  return (
    <section
      className="mb-8 rounded-lg border bg-card p-4"
      aria-labelledby="add-user-heading"
    >
      <h2 id="add-user-heading" className="text-lg font-semibold">
        Add user
      </h2>
      <p className="mb-4 text-sm text-muted-foreground">
        Create an account with a temporary password. Share the password securely
        with the user.
      </p>

      <form action={formAction} className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="new-user-full-name">Full name</Label>
            <Input
              id="new-user-full-name"
              name="fullName"
              autoComplete="name"
              required
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="new-user-email">Email</Label>
            <Input
              id="new-user-email"
              name="email"
              type="email"
              autoComplete="email"
              required
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="new-user-role">Role</Label>
            <select
              id="new-user-role"
              name="role"
              defaultValue="requester"
              className="field-control"
              required
            >
              {appRoles.map((role) => (
                <option key={role} value={role}>
                  {roleLabels[role]}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="new-user-temporary-password">
              Temporary password
            </Label>
            <Input
              id="new-user-temporary-password"
              name="temporaryPassword"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
            />
            <p className="text-xs text-muted-foreground">
              At least 8 characters.
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="new-user-approver">
              Assigned Requisition Approver (optional)
            </Label>
            <select
              id="new-user-approver"
              name="approverId"
              defaultValue=""
              className="field-control"
            >
              <option value="">No Requisition Approver</option>
              {approvers.map((approver) => (
                <option key={approver.userId} value={approver.userId}>
                  {approver.fullName}
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-center gap-2 self-end pb-2 text-sm font-medium">
            <input
              name="isMechanic"
              type="checkbox"
              value="on"
              className="size-4 accent-primary"
            />
            Mechanic account
          </label>
        </div>

        <FormMessage result={result} />
        <div>
          <SubmitButton>Create account</SubmitButton>
        </div>
      </form>
    </section>
  );
}
