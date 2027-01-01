/** Domain types (#290, re-exported from types.ts): Player accounts, sign-in tokens and OAuth links */
import type { ResolvedUiPreferences } from "@/lib/preferences/ui-preferences";

export type PlayerSkillLevel = "beginner" | "intermediate" | "advanced";

export type PlayerGender = "male" | "female";

export type ProfileVisibilityLevel = "everyone" | "group_members" | "only_you";

export interface ProfileVisibilitySettings {
  readonly profile: ProfileVisibilityLevel;
  readonly activities: ProfileVisibilityLevel;
  readonly ratingStats: ProfileVisibilityLevel;
  readonly chemistry: ProfileVisibilityLevel;
  readonly groups: ProfileVisibilityLevel;
}

export const DEFAULT_PROFILE_VISIBILITY_SETTINGS: ProfileVisibilitySettings = {
  profile: "everyone",
  activities: "everyone",
  ratingStats: "everyone",
  chemistry: "everyone",
  groups: "everyone",
};

export interface PlayerAccountRecord {
  readonly id: string;
  /** The competitor that owns this rating (#229). Set on every stored record. */
  readonly competitorId?: string | null;
  readonly username: string;
  name: string;
  gender?: PlayerGender;
  readonly isPublic?: boolean;
  readonly visibilitySettings?: ProfileVisibilitySettings;
  readonly passwordHash?: string | null;
  readonly skillLevel: PlayerSkillLevel;
  readonly initialRating: number;
  rating?: number;
  ratedGamesPlayed?: number;
  email?: string | null;
  emailVerified?: boolean;
  avatarColor?: string | null;
  avatarIcon?: string | null;
  readonly uiPreferences?: ResolvedUiPreferences;
  readonly createdAt: Date;
}

export interface OAuthAccountRecord {
  readonly id: string;
  readonly accountId: string;
  readonly provider: string;
  readonly providerUserId: string;
  readonly email?: string | null;
  readonly createdAt: Date;
}

export interface PasswordResetTokenRecord {
  readonly id: string;
  readonly accountId: string;
  readonly tokenHash: string;
  readonly expiresAt: Date;
  readonly createdAt: Date;
}

export interface EmailVerificationTokenRecord {
  readonly id: string;
  readonly accountId: string;
  readonly email: string;
  readonly tokenHash: string;
  readonly expiresAt: Date;
  readonly createdAt: Date;
}
