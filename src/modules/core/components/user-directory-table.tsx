import { EmptyState } from "@/components/ui/empty-state";

import { roleLabels } from "../types/role.type";
import type { UserDirectoryRow } from "../types/user.type";

export function UserDirectoryTable({ users }: { users: UserDirectoryRow[] }) {
  if (users.length === 0) {
    return (
      <EmptyState
        title="No users found."
        description="There are no user accounts to display."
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
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
