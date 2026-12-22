import type { Metadata } from "next";
import { can, ROLE_LABELS } from "@/modules/auth/permissions";
import { requireViewer } from "@/modules/auth/viewer";
import { listUsers } from "@/modules/users/service";
import { Badge, Card, PageHeader } from "@/ui/Page";
import { AddUserButton, UserRowActions } from "./UserControls";

export const metadata: Metadata = { title: "Users" };

export default async function UsersPage() {
  const viewer = await requireViewer();
  const manage = can(viewer, "users.manage");
  const users = await listUsers();

  return (
    <>
      <PageHeader
        title="Users"
        description="People who can sign in to the CRM. Admins can do everything; Limited users can't manage users, settings or money."
        actions={manage && <AddUserButton />}
      />
      <Card>
        <ul className="divide-y divide-border">
          {users.map((user) => (
            <li key={user.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <div className="min-w-0">
                <p className="font-medium text-ink">
                  {user.name} {user.id === viewer.id && <span className="text-sm font-normal text-muted">(you)</span>}
                </p>
                <p className="truncate text-sm text-muted">{user.email}</p>
              </div>
              {manage && user.id !== viewer.id ? (
                <UserRowActions user={user} />
              ) : (
                <div className="flex gap-2">
                  <Badge>{ROLE_LABELS[user.role]}</Badge>
                  {!user.active && <Badge>Turned off</Badge>}
                </div>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
