"use client";

import { useActionState, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";

import {
  changeUserRoleAction,
  deactivateUserAction,
  reactivateUserAction,
  resetUserPasswordAction,
  setUserApproverAction,
} from "../actions/user-management.actions";
import { appRoles, roleLabels } from "../types/role.type";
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
            <th className="px-3 py-2">Assigned Requisition Approver</th>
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
                <div className="flex min-w-72 flex-col gap-3">
                  <RoleForm user={user} currentUserId={currentUserId} />
                  <ApproverForm user={user} users={users} />
                  <PasswordResetForm user={user} />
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
        {/* Keyed on the saved value: React resets the form after the action, and
            without a fresh select it falls back to the old default option. */}
        <select
          key={user.approverId ?? "none"}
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

function RoleForm({
  user,
  currentUserId,
}: {
  user: UserDirectoryRow;
  currentUserId: number;
}) {
  const [result, formAction] = useActionState(changeUserRoleAction, null);
  const isCurrentUser = user.userId === currentUserId;

  return (
    <form action={formAction} className="flex flex-col items-start gap-2">
      <input type="hidden" name="userId" value={user.userId} />
      <label className="flex w-full flex-col gap-1 text-xs font-medium">
        Role
        {/* Keyed on the saved role for the same reason as the approver select. */}
        <select
          key={user.role}
          aria-label={`Role for ${user.fullName}`}
          className="field-control text-sm font-normal"
          defaultValue={user.role}
          disabled={isCurrentUser}
          name="role"
          required
        >
          {appRoles.map((role) => (
            <option key={role} value={role}>
              {roleLabels[role]}
            </option>
          ))}
        </select>
      </label>
      <SubmitButton disabled={isCurrentUser} size="sm" variant="outline">
        Save role
      </SubmitButton>
      {isCurrentUser && (
        <p className="text-xs text-muted-foreground">
          You cannot change your own role.
        </p>
      )}
      <FormMessage result={result} />
    </form>
  );
}

function PasswordResetForm({ user }: { user: UserDirectoryRow }) {
  const [open, setOpen] = useState(false);
  const [result, formAction, isPending] = useActionState(resetUserPasswordAction, null);
  const formRef = useRef<HTMLFormElement>(null);
  const authorizedSubmission = useRef(false);
  const formId = `reset-user-password-${user.userId}`;

  return (
    <form
      ref={formRef}
      id={formId}
      action={formAction}
      className="flex flex-col items-start gap-2"
      onSubmit={(event) => {
        if (!authorizedSubmission.current) {
          event.preventDefault();
          setOpen(true);
          return;
        }

        authorizedSubmission.current = false;
        setOpen(false);
      }}
    >
      <input type="hidden" name="userId" value={user.userId} />
      <label className="flex w-full flex-col gap-1 text-xs font-medium">
        Temporary password
        <input
          aria-label={`Temporary password for ${user.fullName}`}
          autoComplete="new-password"
          className="field-control text-sm font-normal"
          minLength={8}
          name="temporaryPassword"
          readOnly={open}
          required
          type="password"
        />
      </label>
      <Dialog open={open} onOpenChange={setOpen}>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            if (formRef.current?.reportValidity()) {
              setOpen(true);
            }
          }}
        >
          Reset password
        </Button>
        <DialogContent>
          <DialogHeader className="gap-1 border-b pb-4">
            <DialogTitle className="text-xl font-semibold font-stretch-85%">
              Reset password?
            </DialogTitle>
            <DialogDescription className="text-sm">
              Reset the password for {user.fullName}? The new password takes effect immediately.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="border-t pt-4">
            <DialogClose render={<Button type="button" variant="outline" />}>
              Cancel
            </DialogClose>
            <Button
              type="submit"
              form={formId}
              disabled={isPending}
              onClick={() => {
                authorizedSubmission.current = open;
              }}
              variant="outline"
            >
              Confirm reset
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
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
  const [open, setOpen] = useState(false);
  const [result, formAction, isPending] = useActionState(deactivateUserAction, null);
  const isCurrentUser = user.userId === currentUserId;
  const formRef = useRef<HTMLFormElement>(null);
  const authorizedSubmission = useRef(false);
  const formId = `deactivate-user-${user.userId}`;

  return (
    <form
      ref={formRef}
      id={formId}
      action={formAction}
      className="flex flex-col items-start gap-2"
      onSubmit={(event) => {
        if (!authorizedSubmission.current) {
          event.preventDefault();
          setOpen(true);
          return;
        }

        authorizedSubmission.current = false;
        setOpen(false);
      }}
    >
      <input type="hidden" name="userId" value={user.userId} />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger
          render={
            <Button
              type="button"
              disabled={isCurrentUser}
              size="sm"
              variant="destructive"
            />
          }
        >
          Deactivate account
        </DialogTrigger>
        <DialogContent>
          <DialogHeader className="gap-1 border-b pb-4">
            <DialogTitle className="text-xl font-semibold font-stretch-85%">
              Deactivate account?
            </DialogTitle>
            <DialogDescription className="text-sm">
              Deactivate the account for {user.fullName}? They will not be able to sign in.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="border-t pt-4">
            <DialogClose render={<Button type="button" variant="outline" />}>
              Cancel
            </DialogClose>
            <Button
              type="submit"
              form={formId}
              disabled={isPending || isCurrentUser}
              onClick={() => {
                authorizedSubmission.current =
                  open && (formRef.current?.reportValidity() ?? false);
              }}
              variant="destructive"
            >
              Deactivate account
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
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
