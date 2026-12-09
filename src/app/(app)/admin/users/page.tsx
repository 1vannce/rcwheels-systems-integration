import type { Metadata } from "next";

import PageHeader from "@/components/page-header";
import { listUsersService, requireScreen } from "@/modules/core";
import { UserCreateForm } from "@/modules/core/components/user-create-form";
import { UserDirectoryTable } from "@/modules/core/components/user-directory-table";

export const metadata: Metadata = { title: "Users" };

export default async function UsersPage() {
  const user = await requireScreen("admin-users");
  const users = await listUsersService(user);

  return (
    <>
      <PageHeader
        title="Users"
        description="Create accounts, manage roles and assigned Requisition Approvers, reset passwords, and activate or deactivate accounts."
      />
      <UserCreateForm users={users} />
      <UserDirectoryTable users={users} currentUserId={user.userId} />
    </>
  );
}
