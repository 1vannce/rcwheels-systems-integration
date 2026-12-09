"use client";

import { useActionState } from "react";

import { EmptyState } from "@/components/ui/empty-state";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";

import {
  deactivateUserAction,
  reactivateUserAction,
  setUserApproverAction,
} from "../actions/user-management.actions";
import { roleLabels } from "../types/role.type";
import type { UserDirectoryRow } from "../types/user.type";

export function UserDirectoryTable({
  users,
  currentUserId,
}: {
  users: UserDirectoryRow[];
  currentUserId: number;
}) {
  if (users.length === 0) {
    return (
      <EmptyState
        title="No users found."
        description="There are no user accounts to manage."
      />
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border bg-card">
      <table className="data-table">
        <thead>
          <tr>
            <th className="px-3 py-2">Name</th>
            <th className="px-3 py-2">Email</th>
            <th className="px-3 py-2">Role</th>
            <th className="px-3 py-2">Assigned approver</th>
            <th className="px-3 py-2">Status</th>
            <th className="px-3 py-2">Account management</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {users.map((user) => (
            <tr key={user.userId}>
              <td className="px-3 py-2 whitespace-nowrap">{user.fullName}</td>
              <td className="px-3 py-2 whitespace-nowrap">{user.email}</td>
              <td className="px-3 py-2">{roleLabels[user.role]}</td>
              <td className="px-3 py-2">{user.approverName ?? "None"}</td>
              <td className="px-3 py-2">{user.isActive ? "Active" : "Inactive"}</td>
              <td className="px-3 py-2 align-top">
                <div className="flex min-w-64 flex-col gap-3">
                  <ApproverForm user={user} users={users} />
                  <UserStatusForm user={user} currentUserId={currentUserId} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ApproverForm({
  user,
  users,
}: {
  user: UserDirectoryRow;
  users: UserDirectoryRow[];
}) {
  const [result, formAction] = useActionState(setUserApproverAction, null);
  const eligibleApprovers = users.filter(
    (candidate) =>
      candidate.userId !== user.userId &&
      candidate.role === "requisition_approver" &&
      candidate.isActive,
  );
  const currentApproverIsEligible = eligibleApprovers.some(
    (candidate) => candidate.userId === user.approverId,
  );

  return (
    <form action={formAction} className="flex flex-col gap-2">
      <input type="hidden" name="userId" value={user.userId} />
      <label className="flex flex-col gap-1 text-xs font-medium">
        Assigned Requisition Approver
        <select
          aria-label={`Assigned Requisition Approver for ${user.fullName}`}
          className="h-8 w-full rounded-md border border-input bg-card px-2 text-sm font-normal focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
          defaultValue={user.approverId?.toString() ?? ""}
          name="approverId"
        >
          <option value="">No Requisition Approver</option>
          {!currentApproverIsEligible && user.approverId !== null && (
            <option disabled value={user.approverId}>
              {user.approverName ?? "Unavailable Requisition Approver"} (not eligible)
            </option>
          )}
          {eligibleApprovers.map((approver) => (
            <option key={approver.userId} value={approver.userId}>
              {approver.fullName}
            </option>
          ))}
        </select>
      </label>
      <SubmitButton size="sm" variant="outline">
        Save approver
      </SubmitButton>
      <FormMessage result={result} />
    </form>
  );
}

function UserStatusForm({
  user,
  currentUserId,
}: {
  user: UserDirectoryRow;
  currentUserId: number;
}) {
  return user.isActive ? (
    <DeactivateForm user={user} currentUserId={currentUserId} />
  ) : (
    <ReactivateForm user={user} />
  );
}

function DeactivateForm({
  user,
  currentUserId,
}: {
  user: UserDirectoryRow;
  currentUserId: number;
}) {
  const [result, formAction] = useActionState(deactivateUserAction, null);
  const isCurrentUser = user.userId === currentUserId;

  return (
    <form action={formAction} className="flex flex-col items-start gap-2">
      <input type="hidden" name="userId" value={user.userId} />
      <SubmitButton disabled={isCurrentUser} size="sm" variant="destructive">
        Deactivate account
      </SubmitButton>
      {isCurrentUser && (
        <p className="text-xs text-muted-foreground">You cannot deactivate your own account.</p>
      )}
      <FormMessage result={result} />
    </form>
  );
}

function ReactivateForm({ user }: { user: UserDirectoryRow }) {
  const [result, formAction] = useActionState(reactivateUserAction, null);

  return (
    <form action={formAction} className="flex flex-col items-start gap-2">
      <input type="hidden" name="userId" value={user.userId} />
      <SubmitButton size="sm" variant="outline">
        Reactivate account
      </SubmitButton>
      <FormMessage result={result} />
    </form>
  );
}
