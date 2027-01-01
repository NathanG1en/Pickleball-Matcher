/** Domain types (#290, re-exported from types.ts): Groups, organizers, the roster and guest profiles */
import type { PlayerGender, ProfileVisibilitySettings } from "./identity-types";

export type GroupOrganizerPermissionKey =
  | "edit_group_name"
  | "edit_group_privacy"
  | "manage_organizers"
  | "manage_member_permissions"
  | "delete_group"
  | "members_revise_session"
  | "members_start_open_play";

export interface GroupOrganizerPermissions {
  readonly edit_group_name: boolean;
  readonly edit_group_privacy: boolean;
  readonly manage_organizers: boolean;
  readonly manage_member_permissions: boolean;
  readonly delete_group: boolean;
  readonly members_revise_session: boolean;
  readonly members_revise_session_window_hours: number | null;
  readonly members_start_open_play: boolean;
}

export const DEFAULT_GROUP_ORGANIZER_PERMISSIONS: GroupOrganizerPermissions = {
  edit_group_name: true,
  edit_group_privacy: true,
  manage_organizers: false,
  manage_member_permissions: false,
  delete_group: false,
  members_revise_session: false,
  members_revise_session_window_hours: null,
  members_start_open_play: false,
};

export interface GroupRecord {
  readonly id: string;
  readonly name: string;
  readonly createdAt: Date;
  readonly isPublic?: boolean;
  readonly ownerAccountId?: string | null;
  readonly organizerPermissions?: GroupOrganizerPermissions;
}

export interface PublicGroupRecord {
  readonly id: string;
  readonly name: string;
  readonly playerCount: number;
  readonly isMember?: boolean;
  readonly isHost?: boolean;
  readonly isOrganizer?: boolean;
}

export interface GroupOrganizerRecord {
  readonly accountId: string;
  readonly username: string;
  readonly name: string;
  readonly isHost: boolean;
}

export interface GuestAccountRecord {
  readonly id: string;
  /** The competitor that owns this rating (#229). Set on every stored record. */
  readonly competitorId?: string | null;
  name: string;
  gender?: PlayerGender | null;
  readonly initialRating: number;
  rating: number;
  ratedGamesPlayed: number;
  readonly shareToken: string;
  readonly createdInGroupId?: string | null;
  readonly createdAt: Date;
}

export interface SharedGroupGuestSummary {
  readonly guestAccountId: string;
  readonly name: string;
  readonly gender?: PlayerGender | null;
  readonly initialRating: number;
  readonly rating: number;
  readonly ratedGamesPlayed: number;
  readonly shareToken: string;
  readonly sourceGroupId: string;
  readonly sourceGroupName: string;
}

/**
 * A roster row as stored (#229): who it is, in which group, and its per-group flags. It
 * carries no rating: the rating belongs to the competitor `competitorId` points at. Writes
 * to the roster take this shape; screens read `PlayerRecord`.
 */
export interface RosterEntry {
  readonly id: string;
  readonly groupId: string;
  /** The competitor that owns this row's rating: its account's or guest profile's. */
  readonly competitorId: string;
  readonly name: string;
  readonly gender?: PlayerGender | null;
  readonly active: boolean;
  readonly accountId?: string | null;
  readonly guestAccountId?: string | null;
  readonly pinned?: boolean;
  /** A per-group flag: this guest's starting rating was edited once and is now fixed. */
  readonly initialRatingEdited?: boolean;
}

/**
 * A roster row to create. The repository picks its competitor: the account's or guest
 * profile's, or a new guest profile's for a row with no owner.
 */
export type NewRosterEntry = Omit<RosterEntry, "competitorId"> & {
  /** Share token for the guest profile created for a row with no owner. */
  readonly guestShareToken?: string | null;
};

/** Roster row fields `updatePlayer` writes; a field left out is not touched. */
export type RosterEntryUpdate = Partial<Pick<RosterEntry, "name" | "gender" | "active" | "pinned" | "initialRatingEdited">> & {
  readonly id: string;
  readonly groupId: string;
};

/**
 * The read model of a roster row (#229): the stored row with its competitor's rating and
 * its owner's name, username, avatar and visibility joined in. Never written back.
 */
export interface PlayerRecord extends Omit<RosterEntry, "competitorId"> {
  /** The competitor that owns this rating. Set on every record a repository returns. */
  readonly competitorId?: string | null;
  readonly initialRating: number;
  readonly rating: number;
  readonly ratedGamesPlayed: number;
  readonly guestShareToken?: string | null;
  readonly username?: string | null;
  readonly isPublic?: boolean;
  readonly visibilitySettings?: ProfileVisibilitySettings;
  readonly avatarColor?: string | null;
  readonly avatarIcon?: string | null;
}
