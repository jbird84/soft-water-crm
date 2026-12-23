import type { Metadata } from "next";
import { can, ROLE_LABELS } from "@/modules/auth/permissions";
import { requireViewer } from "@/modules/auth/viewer";
import { listUsers } from "@/modules/users/service";
import { Avatar } from "@/ui/Avatar";
import { Badge, Card, PageHeader } from "@/ui/Page";
import { AddUserButton, UserPhotoButton, UserRowActions } from "./UserControls";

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
              <div className="flex min-w-0 items-center gap-3">
                <Avatar path={user.imagePath} name={user.name} />
                <div className="min-w-0">
                  <p className="font-medium text-ink">
                    {user.name} {user.id === viewer.id && <span className="text-sm font-normal text-muted">(you)</span>}
                  </p>
                  <p className="truncate text-sm text-muted">{user.email}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(manage || user.id === viewer.id) && <UserPhotoButton user={user} />}
                {manage && user.id !== viewer.id ? (
                  <UserRowActions user={user} />
                ) : (
                  <>
                    <Badge>{ROLE_LABELS[user.role]}</Badge>
                    {!user.active && <Badge>Turned off</Badge>}
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
