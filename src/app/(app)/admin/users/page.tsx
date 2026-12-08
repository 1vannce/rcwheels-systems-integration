import type { Metadata } from "next";

import PageHeader from "@/components/page-header";
import { listUsersService, requireScreen } from "@/modules/core";
import { UserDirectoryTable } from "@/modules/core/components/user-directory-table";

export const metadata: Metadata = { title: "Users" };

export default async function UsersPage() {
  const user = await requireScreen("admin-users");
  const users = await listUsersService(user);

  return (
    <>
      <PageHeader
        title="Users"
        description="View user accounts, their roles and assigned approvers, and whether each account is active. Account changes are not available here."
      />
      <UserDirectoryTable users={users} />
    </>
  );
}
