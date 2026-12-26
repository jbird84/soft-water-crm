/**
 * Who can do what. Pages hide what a role can't do, and every server action
 * checks again with assertCan, because hiding a button isn't security.
 *
 * To add a rule: add a permission here, give it to the roles that should
 * have it, and check it where the action happens.
 */
export type Role = "admin" | "limited";

export type Permission =
  | "users.manage" // add, edit, remove CRM users
  | "settings.manage" // business settings and board stages
  | "contractors.manage" // add, edit, remove contractors
  | "products.delete"
  | "products.editPrice" // change the price of an existing product
  | "leads.delete"
  | "money.view" // totals, amounts paid, revenue stats (limited users see only what's still owed)
  | "payments.record" // charge a balance or record cash/check
  | "blog.manage"; // the website's blog: keyword plan, drafts, publishing

const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  admin: [
    "users.manage",
    "settings.manage",
    "contractors.manage",
    "products.delete",
    "products.editPrice",
    "leads.delete",
    "money.view",
    "payments.record",
    "blog.manage",
  ],
  limited: [],
};

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Admin",
  limited: "Limited",
};

export function can(viewer: { role: Role }, permission: Permission): boolean {
  return ROLE_PERMISSIONS[viewer.role].includes(permission);
}
