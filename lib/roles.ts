export const APP_ROLES = ["ADMIN", "EDITOR", "STUDENT"] as const;

export type AppRole = (typeof APP_ROLES)[number];

/** Roles allowed to edit existing handouts (notes), lessons and blocks. */
export const CONTENT_EDITOR_ROLES: AppRole[] = ["ADMIN", "EDITOR"];

export function isAdminRole(role?: string | null): role is "ADMIN" {
  return role === "ADMIN";
}

export function canEditContent(role?: string | null): boolean {
  return role === "ADMIN" || role === "EDITOR";
}

/** Only admins may create or delete handouts; editors edit what exists. */
export function canManageHandouts(role?: string | null): boolean {
  return role === "ADMIN";
}

export function canAssignRoles(role?: string | null): boolean {
  return role === "ADMIN";
}

export const ROLE_LABELS: Record<AppRole, string> = {
  ADMIN: "مدیر",
  EDITOR: "ویرایشگر",
  STUDENT: "دانشجو",
};

export function roleLabel(role?: string | null): string {
  return role && role in ROLE_LABELS ? ROLE_LABELS[role as AppRole] : "کاربر";
}
