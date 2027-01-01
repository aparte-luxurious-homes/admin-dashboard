/**
 * Receptionist mode (api-v1 services/receptionists).
 *
 * A receptionist's account stays a GUEST. What lets them into the dashboard
 * is `user.receptionist`, the link to the one owner they work for, which the
 * API puts on every sign-in and on GET /profile. While it is there the
 * dashboard behaves as that owner's dashboard, trimmed to what the owner
 * switched on, and every API call carries `X-Receptionist: 1`. The API is the
 * authority: without the header the same person is an ordinary guest, and a
 * route the owner did not open for them answers 403 whatever this file says.
 */
import { UserRole } from "./enums";
import type { IUser } from "./types";

export const RECEPTIONIST_HEADER = "X-Receptionist";

export const RECEPTIONIST_PERMISSIONS = {
  createOfflineBookings: "create_offline_bookings",
  createOnlineBookings: "create_online_bookings",
  checkInOut: "check_in_out",
  respondToRequests: "respond_to_requests",
  requestCancellations: "request_cancellations",
  editCalendar: "edit_calendar",
  editPrices: "edit_prices",
  editListing: "edit_listing",
  addUnits: "add_units",
  addProperties: "add_properties",
  viewEarnings: "view_earnings",
} as const;

export type ReceptionistPermission =
  (typeof RECEPTIONIST_PERMISSIONS)[keyof typeof RECEPTIONIST_PERMISSIONS];

export interface IReceptionistAccess {
  id: string;
  status: "ACTIVE" | "PAUSED";
  name: string;
  owner: { id: string; name: string; active: boolean } | null;
  permissions: ReceptionistPermission[];
  property_ids: string[];
}

type MaybeUser = (IUser & { receptionist?: IReceptionistAccess | null }) | null | undefined;

/** True for a guest account that works as someone's receptionist. */
export const isReceptionist = (user: MaybeUser): boolean =>
  !!user && user.role === UserRole.GUEST && !!user.receptionist;

/** Active, not paused, and the owner's account is usable. */
export const isActiveReceptionist = (user: MaybeUser): boolean =>
  isReceptionist(user) &&
  user!.receptionist!.status === "ACTIVE" &&
  !!user!.receptionist!.owner?.active;

export const receptionistOf = (user: MaybeUser): IReceptionistAccess | null =>
  isReceptionist(user) ? user!.receptionist! : null;

/** The role the dashboard's screens should treat this user as. */
export const effectiveRole = (user: MaybeUser): UserRole | undefined =>
  isReceptionist(user) ? UserRole.OWNER : (user?.role as UserRole | undefined);

/** Whose data the screens are about: the owner, for a receptionist. */
// `IUser.id` is typed number but holds the API's UUID string; callers pass it
// straight through, so this keeps the same loose type.
export const actingOwnerId = (user: MaybeUser): any =>
  isReceptionist(user) ? user!.receptionist!.owner?.id : user?.id;

/** Whether the owner switched `permission` on. Always true for everyone else:
 * the role checks the page already makes still apply to them. */
export const deskCan = (user: MaybeUser, permission: ReceptionistPermission): boolean =>
  !isReceptionist(user) || user!.receptionist!.permissions.includes(permission);

export const deskCanAny = (user: MaybeUser, ...permissions: ReceptionistPermission[]): boolean =>
  !isReceptionist(user) || permissions.some((p) => user!.receptionist!.permissions.includes(p));

// The header has to be right on the very first request after sign-in or a
// reload, before any React effect has run, so the mode is kept here (and in
// localStorage) rather than read from the Redux store.
const STORAGE_KEY = "aparte.receptionistMode";
let mode: boolean =
  typeof window !== "undefined" && window.localStorage?.getItem(STORAGE_KEY) === "1";

export const receptionistModeOn = (): boolean => mode;

/** Call wherever the signed-in user is set or cleared. */
export const syncReceptionistMode = (user: MaybeUser): void => {
  mode = isReceptionist(user);
  if (typeof window === "undefined") return;
  try {
    if (mode) window.localStorage.setItem(STORAGE_KEY, "1");
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Private mode etc.: the in-memory flag still holds for this tab.
  }
};

/** The 403 codes that mean the access itself is gone or paused. */
export const RECEPTIONIST_ACCESS_CODES = new Set([
  "RECEPTIONIST_ACCESS_ENDED",
  "RECEPTIONIST_ACCESS_PAUSED",
  "RECEPTIONIST_INVITE_PENDING",
]);
