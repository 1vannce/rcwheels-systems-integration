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
        description="Manage assigned Requisition Approvers and activate or deactivate user accounts."
      />
      <UserDirectoryTable users={users} currentUserId={user.userId} />
    </>
  );
}
