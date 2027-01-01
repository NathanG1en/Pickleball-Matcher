import type postgres from "postgres";

import type { IdentityRepository } from "@/lib/domain/repositories";
import type {
  EmailVerificationTokenRecord,
  OAuthAccountRecord,
  PasswordResetTokenRecord,
  PlayerAccountRecord,
  PlayerGender,
  ProfileVisibilitySettings,
} from "@/lib/domain/types";
import { parseProfileVisibilitySettings } from "@/lib/privacy/profile-visibility";
import { parseUiPreferences, type ResolvedUiPreferences } from "@/lib/preferences/ui-preferences";
import { accountCompetitorId } from "@/lib/domain/competitor";
import { deleteUnusedCompetitors, freshCompetitorId } from "@/lib/db/postgres-competitors";

export type PlayerAccountRow = {
  id: string;
  competitor_id?: string | null;
  username: string;
  name: string;
  gender?: "male" | "female" | null;
  is_public?: boolean;
  visibility_settings?: unknown;
  password_hash?: string | null;
  skill_level: "beginner" | "intermediate" | "advanced";
  initial_rating: number;
  rating?: number;
  rated_games_played?: number;
  email?: string | null;
  email_verified?: boolean;
  avatar_color?: string | null;
  avatar_icon?: string | null;
  ui_preferences?: unknown;
  created_at: Date;
};

type OAuthAccountRow = {
  id: string;
  account_id: string;
  provider: string;
  provider_user_id: string;
  email: string | null;
  created_at: Date;
};

type PasswordResetTokenRow = {
  id: string;
  account_id: string;
  token_hash: string;
  expires_at: Date;
  created_at: Date;
};

type EmailVerificationTokenRow = {
  id: string;
  account_id: string;
  email: string;
  token_hash: string;
  expires_at: Date;
  created_at: Date;
};

export const mapPlayerAccount = (row: PlayerAccountRow): PlayerAccountRecord => ({
  id: row.id,
  competitorId: row.competitor_id ?? null,
  username: row.username,
  name: row.name,
  gender: (row.gender as PlayerGender) ?? undefined,
  isPublic: row.is_public ?? true,
  visibilitySettings: parseProfileVisibilitySettings(row.visibility_settings, row.is_public ?? true),
  passwordHash: row.password_hash ?? null,
  skillLevel: row.skill_level,
  initialRating: row.initial_rating,
  rating: row.rating ?? row.initial_rating,
  ratedGamesPlayed: row.rated_games_played ?? 0,
  email: row.email ?? null,
  emailVerified: row.email_verified ?? false,
  avatarColor: row.avatar_color ?? null,
  avatarIcon: row.avatar_icon ?? null,
  uiPreferences: parseUiPreferences(row.ui_preferences),
  createdAt: row.created_at,
});

const mapOAuthAccount = (row: OAuthAccountRow): OAuthAccountRecord => ({
  id: row.id,
  accountId: row.account_id,
  provider: row.provider,
  providerUserId: row.provider_user_id,
  email: row.email,
  createdAt: row.created_at,
});

const mapPasswordResetToken = (row: PasswordResetTokenRow): PasswordResetTokenRecord => ({
  id: row.id,
  accountId: row.account_id,
  tokenHash: row.token_hash,
  expiresAt: row.expires_at,
  createdAt: row.created_at,
});

const mapEmailVerificationToken = (row: EmailVerificationTokenRow): EmailVerificationTokenRecord => ({
  id: row.id,
  accountId: row.account_id,
  email: row.email,
  tokenHash: row.token_hash,
  expiresAt: row.expires_at,
  createdAt: row.created_at,
});

/**
 * Player accounts, sign-in tokens and OAuth links in Postgres (#224). `query` is the pool or
 * the open transaction, so these writes join whatever transaction the caller is in.
 */
export class PostgresIdentityRepository implements IdentityRepository {
  constructor(private readonly query: postgres.Sql) {}

  async getPlayerAccount(accountId: string): Promise<PlayerAccountRecord | null> {
    const rows = await this.query<PlayerAccountRow[]>`
      select a.id, a.username, a.name, a.gender, a.is_public, a.visibility_settings, a.password_hash, a.skill_level, c.initial_rating, c.rating, c.rated_games_played, a.email, a.email_verified, a.avatar_color, a.avatar_icon, a.ui_preferences, a.created_at, a.competitor_id
      from player_accounts a join competitors c on c.id = a.competitor_id where a.id = ${accountId}
    `;
    return rows[0] ? mapPlayerAccount(rows[0]) : null;
  }

  async getPlayerAccountByUsername(username: string): Promise<PlayerAccountRecord | null> {
    const rows = await this.query<PlayerAccountRow[]>`
      select a.id, a.username, a.name, a.gender, a.is_public, a.visibility_settings, a.password_hash, a.skill_level, c.initial_rating, c.rating, c.rated_games_played, a.email, a.email_verified, a.avatar_color, a.avatar_icon, a.ui_preferences, a.created_at, a.competitor_id
      from player_accounts a join competitors c on c.id = a.competitor_id where a.username = ${username.trim().toLowerCase()}
    `;
    return rows[0] ? mapPlayerAccount(rows[0]) : null;
  }

  async getPlayerAccountByEmail(email: string): Promise<PlayerAccountRecord | null> {
    const rows = await this.query<PlayerAccountRow[]>`
      select a.id, a.username, a.name, a.gender, a.is_public, a.visibility_settings, a.password_hash, a.skill_level, c.initial_rating, c.rating, c.rated_games_played, a.email, a.email_verified, a.avatar_color, a.avatar_icon, a.ui_preferences, a.created_at, a.competitor_id
      from player_accounts a join competitors c on c.id = a.competitor_id where lower(trim(a.email)) = ${email.trim().toLowerCase()}
    `;
    return rows[0] ? mapPlayerAccount(rows[0]) : null;
  }

  async lockPlayerAccount(accountId: string): Promise<PlayerAccountRecord | null> {
    const rows = await this.query<PlayerAccountRow[]>`
      select a.id, a.username, a.name, a.gender, a.is_public, a.visibility_settings, a.password_hash, a.skill_level, c.initial_rating, c.rating, c.rated_games_played, a.email, a.email_verified, a.avatar_color, a.avatar_icon, a.ui_preferences, a.created_at, a.competitor_id
      from player_accounts a join competitors c on c.id = a.competitor_id
      where a.id = ${accountId}
      for update
    `;
    return rows[0] ? mapPlayerAccount(rows[0]) : null;
  }

  async createPlayerAccount(account: PlayerAccountRecord): Promise<void> {
    const visibilityJson = account.visibilitySettings ? JSON.stringify(account.visibilitySettings) : null;
    await this.query`
      with competitor as (
        insert into competitors (id, initial_rating, rating, rated_games_played, created_at)
        values (${freshCompetitorId(this.query, accountCompetitorId(account.id))}, ${account.initialRating}, ${account.initialRating}, 0, ${account.createdAt})
        returning id
      )
      insert into player_accounts (id, username, name, gender, is_public, visibility_settings, password_hash, skill_level, email, email_verified, created_at, competitor_id)
      select ${account.id}, ${account.username.trim().toLowerCase()}, ${account.name}, ${account.gender ?? null}, ${account.isPublic ?? true}, ${visibilityJson}::jsonb, ${account.passwordHash ?? null}, ${account.skillLevel}, ${account.email?.trim().toLowerCase() ?? null}, ${account.emailVerified ?? false}, ${account.createdAt}, competitor.id
      from competitor
    `;
  }

  async deletePlayerAccount(accountId: string): Promise<boolean> {
    const deleted = await this.query<{ competitor_id: string | null }[]>`
      delete from player_accounts
      where id = ${accountId}
      returning competitor_id
    `;
    if (deleted.length === 0) return false;
    const competitorIds = deleted
      .map((row) => row.competitor_id)
      .filter((id): id is string => Boolean(id));
    if (competitorIds.length > 0) {
      await deleteUnusedCompetitors(this.query, competitorIds);
    }
    return true;
  }

  async updatePlayerAccountEmail(accountId: string, email: string | null, emailVerified: boolean): Promise<void> {
    const normalized = email ? email.trim().toLowerCase() : null;
    await this.query`
      update player_accounts
      set email = ${normalized},
          email_verified = ${emailVerified}
      where id = ${accountId}
    `;
  }

  async updatePlayerAccountPassword(accountId: string, passwordHash: string): Promise<void> {
    await this.query`
      update player_accounts
      set password_hash = ${passwordHash}, session_version = session_version + 1
      where id = ${accountId}
    `;
  }

  async getPlayerSessionVersion(accountId: string): Promise<number | null> {
    const rows = await this.query<{ session_version: number }[]>`
      select session_version from player_accounts where id = ${accountId}
    `;
    return rows[0] ? Number(rows[0].session_version) : null;
  }

  async createPasswordResetToken(token: PasswordResetTokenRecord): Promise<void> {
    await this.query`
      insert into password_reset_tokens (id, account_id, token_hash, expires_at, created_at)
      values (${token.id}, ${token.accountId}, ${token.tokenHash}, ${token.expiresAt}, ${token.createdAt})
    `;
  }

  async getPasswordResetToken(tokenHash: string): Promise<PasswordResetTokenRecord | null> {
    const rows = await this.query<PasswordResetTokenRow[]>`
      select id, account_id, token_hash, expires_at, created_at
      from password_reset_tokens
      where token_hash = ${tokenHash}
    `;
    return rows[0] ? mapPasswordResetToken(rows[0]) : null;
  }

  async deletePasswordResetToken(id: string): Promise<boolean> {
    const rows = await this.query<{ id: string }[]>`delete from password_reset_tokens where id = ${id} returning id`;
    return rows.length > 0;
  }

  async deletePasswordResetTokensForAccount(accountId: string): Promise<void> {
    await this.query`delete from password_reset_tokens where account_id = ${accountId}`;
  }

  async createEmailVerificationToken(token: EmailVerificationTokenRecord): Promise<void> {
    await this.query`
      insert into email_verification_tokens (id, account_id, email, token_hash, expires_at, created_at)
      values (${token.id}, ${token.accountId}, ${token.email.trim().toLowerCase()}, ${token.tokenHash}, ${token.expiresAt}, ${token.createdAt})
    `;
  }

  async getEmailVerificationToken(tokenHash: string): Promise<EmailVerificationTokenRecord | null> {
    const rows = await this.query<EmailVerificationTokenRow[]>`
      select id, account_id, email, token_hash, expires_at, created_at
      from email_verification_tokens
      where token_hash = ${tokenHash}
    `;
    return rows[0] ? mapEmailVerificationToken(rows[0]) : null;
  }

  async deleteEmailVerificationToken(id: string): Promise<boolean> {
    const rows = await this.query<{ id: string }[]>`delete from email_verification_tokens where id = ${id} returning id`;
    return rows.length > 0;
  }

  async deleteEmailVerificationTokensForAccount(accountId: string): Promise<void> {
    await this.query`delete from email_verification_tokens where account_id = ${accountId}`;
  }

  async createOAuthAccount(account: OAuthAccountRecord): Promise<void> {
    await this.query`
      insert into oauth_accounts (id, account_id, provider, provider_user_id, email, created_at)
      values (${account.id}, ${account.accountId}, ${account.provider}, ${account.providerUserId}, ${account.email?.trim().toLowerCase() ?? null}, ${account.createdAt})
      on conflict (provider, provider_user_id) do update set
        email = excluded.email
    `;
  }

  async getOAuthAccount(provider: string, providerUserId: string): Promise<OAuthAccountRecord | null> {
    const rows = await this.query<OAuthAccountRow[]>`
      select id, account_id, provider, provider_user_id, email, created_at
      from oauth_accounts
      where provider = ${provider} and provider_user_id = ${providerUserId}
    `;
    return rows[0] ? mapOAuthAccount(rows[0]) : null;
  }

  async listOAuthAccountsForPlayer(accountId: string): Promise<readonly OAuthAccountRecord[]> {
    const rows = await this.query<OAuthAccountRow[]>`
      select id, account_id, provider, provider_user_id, email, created_at
      from oauth_accounts
      where account_id = ${accountId}
      order by created_at asc
    `;
    return rows.map(mapOAuthAccount);
  }

  async updatePlayerAccountName(accountId: string, name: string): Promise<void> {
    await this.query.begin(async (transaction) => {
      const transactionQuery = transaction as unknown as postgres.Sql;
      await transactionQuery`update player_accounts set name = ${name} where id = ${accountId}`;
      await transactionQuery`update players set name = ${name} where account_id = ${accountId}`;
    });
  }

  async updatePlayerAccountUsername(accountId: string, username: string): Promise<void> {
    await this.query`
      update player_accounts set username = ${username.trim().toLowerCase()}
      where id = ${accountId}
    `;
  }

  async updatePlayerAccountGender(accountId: string, gender: "male" | "female"): Promise<void> {
    await this.query.begin(async (transaction) => {
      const transactionQuery = transaction as unknown as postgres.Sql;
      await transactionQuery`update player_accounts set gender = ${gender} where id = ${accountId}`;
      await transactionQuery`update players set gender = ${gender} where account_id = ${accountId}`;
    });
  }

  async updatePlayerAccountAvatar(accountId: string, avatarColor: string | null, avatarIcon: string | null): Promise<void> {
    await this.query`
      update player_accounts
      set avatar_color = ${avatarColor},
          avatar_icon = ${avatarIcon}
      where id = ${accountId}
    `;
  }

  async updatePlayerAccountUiPreferences(accountId: string, uiPreferences: ResolvedUiPreferences): Promise<void> {
    await this.query`
      update player_accounts
      set ui_preferences = ${JSON.stringify(uiPreferences)}::jsonb
      where id = ${accountId}
    `;
  }

  async updatePlayerPrivacy(accountId: string, isPublic: boolean, visibilitySettings?: ProfileVisibilitySettings): Promise<void> {
    if (visibilitySettings) {
      await this.query`
        update player_accounts
        set is_public = ${isPublic},
            visibility_settings = ${JSON.stringify(visibilitySettings)}::jsonb
        where id = ${accountId}
      `;
    } else {
      await this.query`
        update player_accounts set is_public = ${isPublic}
        where id = ${accountId}
      `;
    }
  }

  async searchPlayerAccounts(query: string, limit: number = 10): Promise<readonly PlayerAccountRecord[]> {
    const trimmed = query.trim().toLowerCase().replace(/^@/, "");
    if (!trimmed) return [];
    const searchTerm = `%${trimmed}%`;
    const rows = await this.query<PlayerAccountRow[]>`
      -- Lists and searches feed pages and other players' views: never the password hash or email.
      select a.id, a.username, a.name, a.gender, a.is_public, a.visibility_settings, null::text as password_hash, a.skill_level, c.initial_rating, c.rating, c.rated_games_played, null::text as email, false as email_verified, a.avatar_color, a.avatar_icon, a.ui_preferences, a.created_at, a.competitor_id
      from player_accounts a join competitors c on c.id = a.competitor_id
      where (username ilike ${searchTerm} or name ilike ${searchTerm})
      order by (username = ${trimmed}) desc, username asc
      limit ${limit}
    `;
    return rows.map(mapPlayerAccount);
  }

  async listPlayerAccounts(search: string = "", limit: number = 50): Promise<readonly PlayerAccountRecord[]> {
    const trimmed = search.trim().toLowerCase().replace(/^@/, "");
    const searchTerm = `%${trimmed}%`;
    const rows = await this.query<PlayerAccountRow[]>`
      -- Lists and searches feed pages and other players' views: never the password hash or email.
      select a.id, a.username, a.name, a.gender, a.is_public, a.visibility_settings, null::text as password_hash, a.skill_level, c.initial_rating, c.rating, c.rated_games_played, null::text as email, false as email_verified, a.avatar_color, a.avatar_icon, a.ui_preferences, a.created_at, a.competitor_id
      from player_accounts a join competitors c on c.id = a.competitor_id
      where (${trimmed} = '' or username ilike ${searchTerm} or name ilike ${searchTerm})
      order by (${trimmed} != '' and username = ${trimmed}) desc, name asc, username asc
      limit ${limit}
    `;
    return rows.map(mapPlayerAccount);
  }
}
