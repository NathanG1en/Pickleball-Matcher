import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import type { DomainRepository, VersionedUpdate } from "@/lib/domain/repositories";
import type {
  AttendanceRecord,
  EmailVerificationTokenRecord,
  PartnerRequestRecord,
  PasswordResetTokenRecord,
  GroupRecord,
  GroupOrganizerRecord,
  GroupRecapMatch,
  PlayerAccountRecord,
  PlayerRecapMatch,
  PlayerSessionHistoryRecord,
  PlayerSynergyRecord,
  MatchPlayerRecord,
  LiveStampRound,
  OpenPlaySyncRound,
  MatchRecord,
  MatchResultContext,
  OAuthAccountRecord,
  PlayerRecord,
  RatingSnapshot,
  ReplayMatch,
  RoundRecord,
  RoundCompletionContext,
  RoundSitRecord,
  SessionRecord,
  SessionType,
  StartedRoundRecord,
  TournamentRecord,
  ChallengeTemplateRecord,
  GroupTrainingPlanRecord,
  GroupTrainingPlanItemRecord,
  PersonalTrainingPlanRecord,
  PersonalTrainingPlanItemRecord,
  TrainingResultRecord,
  TrainingResultParticipantRecord,
  PartnerTrainingRequest,
  TrainingProgressSummary,
  GroupOrganizerPermissions,
  ProfileVisibilitySettings,
} from "@/lib/domain/types";
import { DEFAULT_GROUP_ORGANIZER_PERMISSIONS } from "@/lib/domain/types";
import { parseGroupOrganizerPermissions } from "@/lib/auth/group-permissions";
import { parseProfileVisibilitySettings } from "@/lib/privacy/profile-visibility";
import type { ScoreBreakdown } from "@/lib/matchmaking/types";
import { RepositoryConflictError } from "@/lib/db/postgres-repositories";
import { replayRatings } from "@/lib/domain/rating-replay";

interface GroupRow {
  id: string;
  name: string;
  created_at: string;
  is_public: number;
  owner_account_id: string | null;
  organizer_permissions?: string | null;
}

interface PlayerAccountRow {
  id: string;
  username: string;
  name: string;
  gender?: "male" | "female" | null;
  is_public?: number;
  visibility_settings?: string | null;
  password_hash: string;
  skill_level: "beginner" | "intermediate" | "advanced";
  initial_rating: number;
  rating?: number;
  rated_games_played?: number;
  email?: string | null;
  email_verified?: number;
  created_at: string;
}

interface PlayerRow {
  id: string;
  group_id: string;
  name: string;
  gender?: "male" | "female" | null;
  initial_rating: number;
  rating: number;
  ratedGamesPlayed?: number;
  rated_games_played: number;
  active: number;
  account_id: string | null;
  username?: string | null;
  is_public?: number | null;
  visibility_settings?: string | null;
}

interface SessionRow {
  id: string;
  group_id: string;
  court_count: number;
  court_player_counts: string;
  stay_together_pairs: string;
  status: "active" | "completed";
  current_round_number: number;
  started_at: string;
  ended_at: string | null;
  version: number;
  type?: "regular" | "open_play" | null;
  name?: string | null;
}

interface PlayerRow {
  id: string;
  group_id: string;
  name: string;
  initial_rating: number;
  rating: number;
  rated_games_played: number;
  active: number;
  created_at: string;
}

interface AttendanceRow {
  session_id: string;
  player_id: string;
  joined_round: number;
  left_round: number | null;
}

interface RoundRow {
  id: string;
  session_id: string;
  round_number: number;
  status: "started" | "completed" | "cancelled";
  seed: number;
  score_breakdown: string;
  created_at: string;
  started_at: string;
  completed_at: string | null;
  version: number;
}

interface MatchRow {
  id: string;
  round_id: string;
  court_number: number;
  status: "pending" | "completed" | "cancelled";
  team1_score: number | null;
  team2_score: number | null;
  completed_at: string | null;
  version: number;
  rated: number;
}

interface MatchPlayerRow {
  match_id: string;
  player_id: string;
  team: 1 | 2;
  rating_before: number | null;
  rating_after: number | null;
}

interface RoundSitRow {
  round_id: string;
  player_id: string;
}

export class SqliteDomainRepository implements DomainRepository {
  public readonly db: DatabaseSync;
  private depth = 0;

  constructor(db: DatabaseSync) {
    this.db = db;
    this.initSchema();
  }

  private initSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS player_accounts (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        gender TEXT,
        is_public INTEGER NOT NULL DEFAULT 1,
        visibility_settings TEXT,
        password_hash TEXT NOT NULL,
        skill_level TEXT NOT NULL,
        initial_rating REAL NOT NULL,
        rating REAL NOT NULL,
        rated_games_played INTEGER NOT NULL DEFAULT 0,
        email TEXT,
        email_verified INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
      CREATE UNIQUE INDEX IF NOT EXISTS player_accounts_username_case_insensitive_unique_idx
        ON player_accounts(lower(username));

      CREATE TABLE IF NOT EXISTS password_reset_tokens (
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS email_verification_tokens (
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL,
        email TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS oauth_accounts (
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL,
        provider TEXT NOT NULL,
        provider_user_id TEXT NOT NULL,
        email TEXT,
        created_at TEXT NOT NULL,
        UNIQUE (provider, provider_user_id)
      );
      CREATE INDEX IF NOT EXISTS oauth_accounts_account_id_idx ON oauth_accounts(account_id);

      CREATE TABLE IF NOT EXISTS groups (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL,
        is_public INTEGER NOT NULL DEFAULT 0,
        owner_account_id TEXT REFERENCES player_accounts(id) ON DELETE SET NULL,
        organizer_permissions TEXT
      );

      CREATE TABLE IF NOT EXISTS players (
        id TEXT PRIMARY KEY,
        group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        gender TEXT,
        initial_rating REAL NOT NULL,
        rating REAL NOT NULL,
        rated_games_played INTEGER NOT NULL,
        active INTEGER NOT NULL,
        account_id TEXT REFERENCES player_accounts(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL
      );
      CREATE UNIQUE INDEX IF NOT EXISTS players_group_account_unique_idx
        ON players(group_id, account_id) WHERE account_id IS NOT NULL;

      CREATE TABLE IF NOT EXISTS group_organizers (
        group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
        account_id TEXT NOT NULL REFERENCES player_accounts(id) ON DELETE CASCADE,
        PRIMARY KEY (group_id, account_id)
      );

      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
        court_count INTEGER NOT NULL,
        court_player_counts TEXT NOT NULL DEFAULT '[]',
        stay_together_pairs TEXT NOT NULL DEFAULT '[]',
        status TEXT NOT NULL,
        current_round_number INTEGER NOT NULL,
        started_at TEXT NOT NULL,
        ended_at TEXT,
        version INTEGER NOT NULL,
        type TEXT NOT NULL DEFAULT 'regular',
        name TEXT
      );
      CREATE TABLE IF NOT EXISTS session_partner_requests (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
        requester_player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
        partner_player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','declined','cancelled')),
        created_at TEXT NOT NULL, resolved_at TEXT, version INTEGER NOT NULL DEFAULT 1,
        CHECK (requester_player_id <> partner_player_id)
      );
      CREATE UNIQUE INDEX IF NOT EXISTS partner_request_outgoing_pending ON session_partner_requests(session_id,requester_player_id) WHERE status='pending';
      CREATE UNIQUE INDEX IF NOT EXISTS partner_request_pair_pending ON session_partner_requests(session_id,min(requester_player_id,partner_player_id),max(requester_player_id,partner_player_id)) WHERE status='pending';


      CREATE TABLE IF NOT EXISTS session_attendance (
        session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
        player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
        joined_round INTEGER NOT NULL,
        left_round INTEGER,
        PRIMARY KEY (session_id, player_id)
      );

      CREATE TABLE IF NOT EXISTS rounds (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
        round_number INTEGER NOT NULL,
        status TEXT NOT NULL,
        seed INTEGER NOT NULL,
        score_breakdown TEXT NOT NULL,
        created_at TEXT NOT NULL,
        started_at TEXT NOT NULL,
        completed_at TEXT,
        version INTEGER NOT NULL,
        UNIQUE (session_id, round_number)
      );

      CREATE TABLE IF NOT EXISTS matches (
        id TEXT PRIMARY KEY,
        round_id TEXT NOT NULL REFERENCES rounds(id) ON DELETE CASCADE,
        court_number INTEGER NOT NULL,
        status TEXT NOT NULL,
        team1_score INTEGER,
        team2_score INTEGER,
        completed_at TEXT,
        version INTEGER NOT NULL,
        rated INTEGER NOT NULL DEFAULT 1,
        UNIQUE (round_id, court_number)
      );

      CREATE TABLE IF NOT EXISTS match_players (
        match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
        player_id TEXT NOT NULL REFERENCES players(id),
        team INTEGER NOT NULL,
        rating_before REAL,
        rating_after REAL,
        PRIMARY KEY (match_id, player_id)
      );

      CREATE TABLE IF NOT EXISTS round_sits (
        round_id TEXT NOT NULL REFERENCES rounds(id) ON DELETE CASCADE,
        player_id TEXT NOT NULL REFERENCES players(id),
        PRIMARY KEY (round_id, player_id)
      );

      CREATE TABLE IF NOT EXISTS simulation_sessions (
        session_number INTEGER PRIMARY KEY,
        session_id TEXT NOT NULL,
        attendees_count INTEGER NOT NULL,
        attendee_names TEXT NOT NULL,
        court_count INTEGER NOT NULL,
        round_count INTEGER NOT NULL,
        mae REAL NOT NULL,
        strongest_true_player TEXT NOT NULL,
        strongest_app_player TEXT NOT NULL,
        weakest_true_player TEXT NOT NULL,
        weakest_app_player TEXT NOT NULL,
        rank_correlation REAL NOT NULL
      );

      CREATE TABLE IF NOT EXISTS simulation_player_metrics (
        session_number INTEGER NOT NULL,
        player_id TEXT NOT NULL,
        player_name TEXT NOT NULL,
        preset TEXT NOT NULL,
        attended_this_session INTEGER NOT NULL,
        sessions_attended_total INTEGER NOT NULL,
        games_played_total INTEGER NOT NULL,
        true_elo REAL NOT NULL,
        app_elo REAL NOT NULL,
        absolute_error REAL NOT NULL,
        true_rank INTEGER NOT NULL,
        app_rank INTEGER NOT NULL,
        PRIMARY KEY (session_number, player_id)
      );

      CREATE TABLE IF NOT EXISTS simulation_matches_log (
        id TEXT PRIMARY KEY,
        session_number INTEGER NOT NULL,
        round_number INTEGER NOT NULL,
        court_number INTEGER NOT NULL,
        team1_p1 TEXT NOT NULL,
        team1_p2 TEXT NOT NULL,
        team2_p1 TEXT NOT NULL,
        team2_p2 TEXT NOT NULL,
        team1_true_elo REAL NOT NULL,
        team2_true_elo REAL NOT NULL,
        p_team1_wins REAL NOT NULL,
        winner INTEGER NOT NULL,
        team1_score INTEGER NOT NULL,
        team2_score INTEGER NOT NULL,
        team1_app_elo_before REAL NOT NULL,
        team2_app_elo_before REAL NOT NULL
      );
    `);
  }

  async transaction<T>(operation: (repository: DomainRepository) => Promise<T>): Promise<T> {
    const sp = `sp_${this.depth++}`;
    this.db.exec(`SAVEPOINT ${sp}`);
    try {
      const result = await operation(this);
      this.db.exec(`RELEASE ${sp}`);
      return result;
    } catch (error) {
      this.db.exec(`ROLLBACK TO ${sp}`);
      throw error;
    } finally {
      this.depth--;
    }
  }

  async getGroup(groupId: string): Promise<GroupRecord | null> {
    const row = this.db
      .prepare("SELECT * FROM groups WHERE id = ?")
      .get(groupId) as GroupRow | undefined;
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      createdAt: new Date(row.created_at),
      isPublic: Boolean(row.is_public),
      ownerAccountId: row.owner_account_id,
      organizerPermissions: parseGroupOrganizerPermissions(row.organizer_permissions),
    };
  }

  async getGroupsByName(name: string): Promise<readonly GroupRecord[]> {
    const rows = this.db
      .prepare("SELECT * FROM groups WHERE name = ?")
      .all(name.trim()) as unknown as GroupRow[];
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      createdAt: new Date(row.created_at),
      isPublic: Boolean(row.is_public),
      ownerAccountId: row.owner_account_id,
      organizerPermissions: parseGroupOrganizerPermissions(row.organizer_permissions),
    }));
  }

  async listPublicGroups(search: string, accountId?: string) {
    const rows = this.db
      .prepare(`
        SELECT g.id, g.name, COUNT(DISTINCT p.id) AS player_count,
          MAX(CASE WHEN mine.id IS NOT NULL THEN 1 ELSE 0 END) AS is_member,
          MAX(CASE WHEN g.owner_account_id = ? THEN 1 ELSE 0 END) AS is_host,
          MAX(CASE WHEN g.owner_account_id = ? OR org.account_id IS NOT NULL THEN 1 ELSE 0 END) AS is_organizer
        FROM groups g LEFT JOIN players p ON p.group_id = g.id AND p.active = 1
        LEFT JOIN players mine ON mine.group_id = g.id AND mine.account_id = ? AND mine.active = 1
        LEFT JOIN group_organizers org ON org.group_id = g.id AND org.account_id = ?
        WHERE g.is_public = 1 AND (? = '' OR instr(lower(g.name), lower(?)) > 0)
        GROUP BY g.id, g.name ORDER BY g.name LIMIT 50
      `)
      .all(accountId ?? "", accountId ?? "", accountId ?? "", accountId ?? "", search.trim(), search.trim()) as unknown as { id: string; name: string; player_count: number; is_member: number; is_host: number; is_organizer: number }[];
    return rows.map((row) => ({ id: row.id, name: row.name, playerCount: row.player_count, isMember: Boolean(row.is_member), isHost: Boolean(row.is_host), isOrganizer: Boolean(row.is_organizer) }));
  }

  async listAccountGroups(accountId: string) {
    const rows = this.db.prepare(`
      SELECT g.id, g.name, COUNT(DISTINCT roster.id) AS player_count,
        MAX(CASE WHEN mine.id IS NOT NULL THEN 1 ELSE 0 END) AS is_member,
        MAX(CASE WHEN g.owner_account_id = ? THEN 1 ELSE 0 END) AS is_host,
        MAX(CASE WHEN g.owner_account_id = ? OR org.account_id IS NOT NULL THEN 1 ELSE 0 END) AS is_organizer
      FROM groups g
      LEFT JOIN players roster ON roster.group_id = g.id AND roster.active = 1
      LEFT JOIN players mine ON mine.group_id = g.id AND mine.account_id = ? AND mine.active = 1
      LEFT JOIN group_organizers org ON org.group_id = g.id AND org.account_id = ?
      WHERE g.owner_account_id = ? OR org.account_id = ? OR mine.id IS NOT NULL
      GROUP BY g.id, g.name ORDER BY g.name
    `).all(accountId, accountId, accountId, accountId, accountId, accountId) as unknown as { id: string; name: string; player_count: number; is_member: number; is_host: number; is_organizer: number }[];
    return rows.map((row) => ({ id: row.id, name: row.name, playerCount: row.player_count, isMember: Boolean(row.is_member), isHost: Boolean(row.is_host), isOrganizer: Boolean(row.is_organizer) }));
  }

  async isGroupOrganizer(groupId: string, accountId: string): Promise<boolean> {
    return Boolean(this.db.prepare(`
      SELECT 1 FROM groups WHERE id = ? AND owner_account_id = ?
      UNION ALL SELECT 1 FROM group_organizers WHERE group_id = ? AND account_id = ?
      LIMIT 1
    `).get(groupId, accountId, groupId, accountId));
  }

  async addGroupOrganizer(groupId: string, accountId: string): Promise<void> {
    this.db.prepare(`INSERT OR IGNORE INTO group_organizers (group_id, account_id)
      SELECT ?, ? WHERE EXISTS (SELECT 1 FROM groups WHERE id = ?)
      AND EXISTS (SELECT 1 FROM player_accounts WHERE id = ?)`).run(groupId, accountId, groupId, accountId);
  }

  async removeGroupOrganizer(groupId: string, accountId: string): Promise<void> {
    this.db.prepare("DELETE FROM group_organizers WHERE group_id = ? AND account_id = ?").run(groupId, accountId);
  }

  async listGroupOrganizers(groupId: string): Promise<readonly GroupOrganizerRecord[]> {
    const rows = this.db.prepare(`
      SELECT p.id AS account_id, p.username, p.name, 1 AS is_host
      FROM groups g JOIN player_accounts p ON p.id = g.owner_account_id
      WHERE g.id = ?
      UNION ALL
      SELECT p.id AS account_id, p.username, p.name, 0 AS is_host
      FROM group_organizers o JOIN player_accounts p ON p.id = o.account_id
      WHERE o.group_id = ?
      ORDER BY is_host DESC, name
    `).all(groupId, groupId) as unknown as { account_id: string; username: string; name: string; is_host: number }[];
    return rows.map((row) => ({ accountId: row.account_id, username: row.username, name: row.name, isHost: Boolean(row.is_host) }));
  }

  async transferGroupHost(groupId: string, newHostAccountId: string): Promise<void> {
    const current = await this.getGroup(groupId);
    if (!current) return;
    const oldHostAccountId = current.ownerAccountId;

    this.db.prepare("UPDATE groups SET owner_account_id = ? WHERE id = ?").run(newHostAccountId, groupId);
    this.db.prepare("DELETE FROM group_organizers WHERE group_id = ? AND account_id = ?").run(groupId, newHostAccountId);
    if (oldHostAccountId) {
      this.db.prepare(`INSERT OR IGNORE INTO group_organizers (group_id, account_id)
        SELECT ?, ? WHERE EXISTS (SELECT 1 FROM groups WHERE id = ?)
        AND EXISTS (SELECT 1 FROM player_accounts WHERE id = ?)`).run(groupId, oldHostAccountId, groupId, oldHostAccountId);
    }
  }

  async getPlayerAccount(accountId: string): Promise<PlayerAccountRecord | null> {
    const row = this.db.prepare("SELECT id, username, name, gender, is_public, visibility_settings, password_hash, skill_level, initial_rating, rating, rated_games_played, email, email_verified, created_at FROM player_accounts WHERE id = ?").get(accountId) as PlayerAccountRow | undefined;
    return row ? this.mapPlayerAccount(row) : null;
  }

  async getPlayerAccountByUsername(username: string): Promise<PlayerAccountRecord | null> {
    const row = this.db.prepare("SELECT id, username, name, gender, is_public, visibility_settings, password_hash, skill_level, initial_rating, rating, rated_games_played, email, email_verified, created_at FROM player_accounts WHERE lower(username) = ?").get(username.trim().toLowerCase()) as PlayerAccountRow | undefined;
    return row ? this.mapPlayerAccount(row) : null;
  }

  async getPlayerAccountByEmail(email: string): Promise<PlayerAccountRecord | null> {
    const row = this.db.prepare("SELECT id, username, name, gender, is_public, visibility_settings, password_hash, skill_level, initial_rating, rating, rated_games_played, email, email_verified, created_at FROM player_accounts WHERE lower(email) = ?").get(email.trim().toLowerCase()) as PlayerAccountRow | undefined;
    return row ? this.mapPlayerAccount(row) : null;
  }

  async updatePlayerAccountEmail(accountId: string, email: string | null, emailVerified: boolean): Promise<void> {
    const norm = email ? email.trim().toLowerCase() : null;
    this.db.prepare("UPDATE player_accounts SET email = ?, email_verified = ? WHERE id = ?").run(norm, emailVerified ? 1 : 0, accountId);
  }

  async updatePlayerAccountPassword(accountId: string, passwordHash: string): Promise<void> {
    this.db.prepare("UPDATE player_accounts SET password_hash = ? WHERE id = ?").run(passwordHash, accountId);
  }

  /** Simulations never sign in, so sessions are never revoked here. */
  async getPlayerSessionVersion(accountId: string): Promise<number | null> {
    return (await this.getPlayerAccount(accountId)) ? 0 : null;
  }

  async createPasswordResetToken(token: PasswordResetTokenRecord): Promise<void> {
    this.db.prepare("INSERT INTO password_reset_tokens (id, account_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)").run(token.id, token.accountId, token.tokenHash, token.expiresAt.toISOString(), token.createdAt.toISOString());
  }

  async getPasswordResetToken(tokenHash: string): Promise<PasswordResetTokenRecord | null> {
    const row = this.db.prepare("SELECT id, account_id, token_hash, expires_at, created_at FROM password_reset_tokens WHERE token_hash = ?").get(tokenHash) as { id: string; account_id: string; token_hash: string; expires_at: string; created_at: string } | undefined;
    if (!row) return null;
    return {
      id: row.id,
      accountId: row.account_id,
      tokenHash: row.token_hash,
      expiresAt: new Date(row.expires_at),
      createdAt: new Date(row.created_at),
    };
  }

  async deletePasswordResetToken(id: string): Promise<boolean> {
    return this.db.prepare("DELETE FROM password_reset_tokens WHERE id = ?").run(id).changes > 0;
  }

  async deletePasswordResetTokensForAccount(accountId: string): Promise<void> {
    this.db.prepare("DELETE FROM password_reset_tokens WHERE account_id = ?").run(accountId);
  }

  async createEmailVerificationToken(token: EmailVerificationTokenRecord): Promise<void> {
    this.db.prepare("INSERT INTO email_verification_tokens (id, account_id, email, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(token.id, token.accountId, token.email.trim().toLowerCase(), token.tokenHash, token.expiresAt.toISOString(), token.createdAt.toISOString());
  }

  async getEmailVerificationToken(tokenHash: string): Promise<EmailVerificationTokenRecord | null> {
    const row = this.db.prepare("SELECT id, account_id, email, token_hash, expires_at, created_at FROM email_verification_tokens WHERE token_hash = ?").get(tokenHash) as { id: string; account_id: string; email: string; token_hash: string; expires_at: string; created_at: string } | undefined;
    if (!row) return null;
    return {
      id: row.id,
      accountId: row.account_id,
      email: row.email,
      tokenHash: row.token_hash,
      expiresAt: new Date(row.expires_at),
      createdAt: new Date(row.created_at),
    };
  }

  async deleteEmailVerificationToken(id: string): Promise<boolean> {
    return this.db.prepare("DELETE FROM email_verification_tokens WHERE id = ?").run(id).changes > 0;
  }

  async deleteEmailVerificationTokensForAccount(accountId: string): Promise<void> {
    this.db.prepare("DELETE FROM email_verification_tokens WHERE account_id = ?").run(accountId);
  }

  async createOAuthAccount(account: OAuthAccountRecord): Promise<void> {
    this.db.prepare(`
      INSERT INTO oauth_accounts (id, account_id, provider, provider_user_id, email, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(provider, provider_user_id) DO UPDATE SET email = excluded.email
    `).run(
      account.id,
      account.accountId,
      account.provider,
      account.providerUserId,
      account.email ?? null,
      account.createdAt.toISOString(),
    );
  }

  async getOAuthAccount(provider: string, providerUserId: string): Promise<OAuthAccountRecord | null> {
    const row = this.db.prepare(
      "SELECT id, account_id, provider, provider_user_id, email, created_at FROM oauth_accounts WHERE provider = ? AND provider_user_id = ?"
    ).get(provider, providerUserId) as { id: string; account_id: string; provider: string; provider_user_id: string; email: string | null; created_at: string } | undefined;
    if (!row) return null;
    return {
      id: row.id,
      accountId: row.account_id,
      provider: row.provider,
      providerUserId: row.provider_user_id,
      email: row.email,
      createdAt: new Date(row.created_at),
    };
  }

  async listOAuthAccountsForPlayer(accountId: string): Promise<readonly OAuthAccountRecord[]> {
    const rows = this.db.prepare(
      "SELECT id, account_id, provider, provider_user_id, email, created_at FROM oauth_accounts WHERE account_id = ? ORDER BY created_at ASC"
    ).all(accountId) as unknown as { id: string; account_id: string; provider: string; provider_user_id: string; email: string | null; created_at: string }[];
    return rows.map((row) => ({
      id: row.id,
      accountId: row.account_id,
      provider: row.provider,
      providerUserId: row.provider_user_id,
      email: row.email,
      createdAt: new Date(row.created_at),
    }));
  }

  private mapPlayerAccount(row: PlayerAccountRow): PlayerAccountRecord {
    return {
      id: row.id,
      username: row.username,
      name: row.name,
      gender: (row.gender as "male" | "female") ?? undefined,
      isPublic: Boolean(row.is_public ?? 1),
      visibilitySettings: row.visibility_settings
        ? parseProfileVisibilitySettings(row.visibility_settings, Boolean(row.is_public ?? 1))
        : undefined,
      passwordHash: row.password_hash,
      skillLevel: row.skill_level,
      initialRating: row.initial_rating,
      rating: row.rating ?? row.initial_rating,
      ratedGamesPlayed: row.rated_games_played ?? 0,
      email: row.email ?? null,
      emailVerified: Boolean(row.email_verified),
      createdAt: new Date(row.created_at),
    };
  }

  async createPlayerAccount(account: PlayerAccountRecord): Promise<void> {
    const visibilityJson = account.visibilitySettings ? JSON.stringify(account.visibilitySettings) : null;
    this.db.prepare(`
      INSERT INTO player_accounts (id, username, name, gender, is_public, visibility_settings, password_hash, skill_level, initial_rating, rating, rated_games_played, email, email_verified, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
    `).run(
      account.id,
      account.username.trim().toLowerCase(),
      account.name,
      account.gender ?? null,
      account.isPublic !== false ? 1 : 0,
      visibilityJson,
      account.passwordHash ?? null,
      account.skillLevel,
      account.initialRating,
      account.initialRating,
      account.email?.trim().toLowerCase() ?? null,
      account.emailVerified ? 1 : 0,
      account.createdAt.toISOString(),
    );
  }

  async updatePlayerAccountName(accountId: string, name: string): Promise<void> {
    this.db.prepare("UPDATE player_accounts SET name = ? WHERE id = ?").run(name, accountId);
    this.db.prepare("UPDATE players SET name = ? WHERE account_id = ?").run(name, accountId);
  }

  async updatePlayerAccountUsername(accountId: string, username: string): Promise<void> {
    this.db.prepare("UPDATE player_accounts SET username = ? WHERE id = ?").run(username.trim().toLowerCase(), accountId);
  }

  async updatePlayerAccountGender(accountId: string, gender: "male" | "female"): Promise<void> {
    this.db.prepare("UPDATE player_accounts SET gender = ? WHERE id = ?").run(gender, accountId);
    this.db.prepare("UPDATE players SET gender = ? WHERE account_id = ?").run(gender, accountId);
  }

  async updatePlayerAccountAvatar(_accountId: string, _avatarColor: string | null, _avatarIcon: string | null): Promise<void> {
    // Avatar customization is not persisted in the simulation SQLite schema
  }

  async updatePlayerAccountUiPreferences(): Promise<void> {
    // UI preferences are not persisted in the simulation SQLite schema
  }

  async updatePlayerPrivacy(accountId: string, isPublic: boolean, visibilitySettings?: ProfileVisibilitySettings): Promise<void> {
    if (visibilitySettings) {
      this.db.prepare("UPDATE player_accounts SET is_public = ?, visibility_settings = ? WHERE id = ?").run(isPublic ? 1 : 0, JSON.stringify(visibilitySettings), accountId);
    } else {
      this.db.prepare("UPDATE player_accounts SET is_public = ? WHERE id = ?").run(isPublic ? 1 : 0, accountId);
    }
  }

  async addPlayerToGroup(accountId: string, groupId: string): Promise<PlayerRecord | null> {
    const group = await this.getGroup(groupId);
    const account = await this.getPlayerAccount(accountId);
    if (!group || !account) return null;
    const existing = this.db.prepare("SELECT * FROM players WHERE group_id = ? AND account_id = ?").get(groupId, accountId) as PlayerRow | undefined;
    if (existing) {
      this.db.prepare("UPDATE players SET active = 1 WHERE id = ?").run(existing.id);
      return { ...this.mapPlayerRecord(existing), active: true };
    }
    const player: PlayerRecord = {
      id: `ply_${randomUUID().slice(0, 12)}`,
      groupId,
      accountId,
      name: account.name,
      initialRating: account.initialRating,
      rating: account.rating ?? account.initialRating,
      ratedGamesPlayed: account.ratedGamesPlayed ?? 0,
      active: true,
    };
    await this.createPlayer(player);
    return player;
  }

  async linkGuestPlayer(groupId: string, playerId: string, accountId: string): Promise<PlayerRecord | null> {
    const account = await this.getPlayerAccount(accountId);
    if (!account) return null;

    const guest = this.db.prepare("SELECT * FROM players WHERE id = ? AND group_id = ?").get(playerId, groupId) as PlayerRow | undefined;
    if (!guest || guest.account_id !== null) return null;

    const existing = this.db.prepare("SELECT id FROM players WHERE group_id = ? AND account_id = ?").get(groupId, accountId) as { id: string } | undefined;

    if (existing) {
      const targetPlayerId = existing.id;

      // session_attendance
      const sAttendances = this.db
        .prepare("SELECT * FROM session_attendance WHERE player_id = ?")
        .all(playerId) as unknown as AttendanceRow[];
      for (const sa of sAttendances) {
        const targetAtt = this.db
          .prepare("SELECT * FROM session_attendance WHERE session_id = ? AND player_id = ?")
          .get(sa.session_id, targetPlayerId) as AttendanceRow | undefined;
        if (targetAtt) {
          const minJoined = Math.min(targetAtt.joined_round, sa.joined_round);
          const mergedLeft =
            targetAtt.left_round === null || sa.left_round === null
              ? null
              : Math.max(targetAtt.left_round, sa.left_round);
          this.db
            .prepare("UPDATE session_attendance SET joined_round = ?, left_round = ? WHERE session_id = ? AND player_id = ?")
            .run(minJoined, mergedLeft, sa.session_id, targetPlayerId);
          this.db
            .prepare("DELETE FROM session_attendance WHERE session_id = ? AND player_id = ?")
            .run(sa.session_id, playerId);
        } else {
          this.db
            .prepare("UPDATE session_attendance SET player_id = ? WHERE session_id = ? AND player_id = ?")
            .run(targetPlayerId, sa.session_id, playerId);
        }
      }

      // match_players
      const sMatches = this.db
        .prepare("SELECT * FROM match_players WHERE player_id = ?")
        .all(playerId) as unknown as MatchPlayerRow[];
      for (const sm of sMatches) {
        const targetMp = this.db
          .prepare("SELECT * FROM match_players WHERE match_id = ? AND player_id = ?")
          .get(sm.match_id, targetPlayerId);
        if (targetMp) {
          this.db
            .prepare("DELETE FROM match_players WHERE match_id = ? AND player_id = ?")
            .run(sm.match_id, playerId);
        } else {
          this.db
            .prepare("UPDATE match_players SET player_id = ? WHERE match_id = ? AND player_id = ?")
            .run(targetPlayerId, sm.match_id, playerId);
        }
      }

      // round_sits
      const sSits = this.db
        .prepare("SELECT * FROM round_sits WHERE player_id = ?")
        .all(playerId) as unknown as RoundSitRow[];
      for (const ss of sSits) {
        const targetSit = this.db
          .prepare("SELECT * FROM round_sits WHERE round_id = ? AND player_id = ?")
          .get(ss.round_id, targetPlayerId) as RoundSitRow | undefined;
        if (targetSit) {
          this.db
            .prepare("DELETE FROM round_sits WHERE round_id = ? AND player_id = ?")
            .run(ss.round_id, playerId);
        } else {
          this.db
            .prepare("UPDATE round_sits SET player_id = ? WHERE round_id = ? AND player_id = ?")
            .run(targetPlayerId, ss.round_id, playerId);
        }
      }

      // delete guest player
      this.db.prepare("DELETE FROM players WHERE id = ? AND group_id = ? AND account_id IS NULL").run(playerId, groupId);

      // update target existing player
      this.db.prepare(`
        UPDATE players
        SET active = 1,
            gender = COALESCE(gender, ?, ?),
            name = ?
        WHERE id = ? AND group_id = ?
      `).run(guest.gender ?? null, account.gender ?? null, account.name, targetPlayerId, groupId);

      await replayRatings(groupId, this);

      const finalTarget = this.db.prepare("SELECT * FROM players WHERE id = ?").get(targetPlayerId) as PlayerRow | undefined;
      return finalTarget ? { ...this.mapPlayerRecord(finalTarget), username: account.username } : null;
    }

    this.db.prepare(`
      UPDATE players
      SET account_id = ?,
          name = ?,
          gender = COALESCE(gender, ?),
          initial_rating = ?,
          rating = COALESCE(?, initial_rating),
          rated_games_played = ?,
          active = 1
      WHERE id = ? AND group_id = ? AND account_id IS NULL
    `).run(
      accountId,
      account.name,
      account.gender ?? null,
      account.initialRating,
      account.rating ?? null,
      account.ratedGamesPlayed ?? 0,
      playerId,
      groupId,
    );

    await replayRatings(groupId, this);

    const updated = this.db.prepare("SELECT * FROM players WHERE id = ?").get(playerId) as PlayerRow | undefined;
    return updated ? { ...this.mapPlayerRecord(updated), username: account.username } : null;
  }

  async getGuestAccount(): Promise<null> {
    return null;
  }

  async getGuestAccountByShareToken(): Promise<null> {
    return null;
  }

  async getGuestAccountStats(): Promise<{ sessions: number; wins: number; losses: number }> {
    return { sessions: 0, wins: 0, losses: 0 };
  }

  async listGuestAccountGroups(): Promise<readonly { groupId: string; groupName: string; playerId: string; active: boolean }[]> {
    return [];
  }

  async listSharedGroupGuests(): Promise<readonly []> {
    return [];
  }

  async addGuestAccountToGroup(): Promise<PlayerRecord | null> {
    return null;
  }

  async linkGuestToGuestAccount(): Promise<PlayerRecord | null> {
    return null;
  }

  async claimGuestAccount(): Promise<null> {
    return null;
  }

  async countGuestAccountRatedGroups(): Promise<number> {
    return 0;
  }

  async joinPublicGroup(accountId: string, groupId: string): Promise<PlayerRecord | null> {
    const group = await this.getGroup(groupId);
    if (!group?.isPublic && group?.ownerAccountId !== accountId) return null;
    return this.addPlayerToGroup(accountId, groupId);
  }

  async leavePublicGroup(accountId: string, groupId: string): Promise<boolean> {
    const group = await this.getGroup(groupId);
    if (group?.ownerAccountId === accountId) return false;
    this.db.prepare("DELETE FROM group_organizers WHERE group_id = ? AND account_id = ?").run(groupId, accountId);
    const leaving = this.db
      .prepare("SELECT id FROM players WHERE group_id = ? AND account_id = ? AND active = 1")
      .all(groupId, accountId) as { id: string }[];
    const result = this.db.prepare(
      "UPDATE players SET active = 0 WHERE group_id = ? AND account_id = ? AND active = 1",
    ).run(groupId, accountId);
    for (const { id } of leaving) this.closeAttendanceOnDeactivation(id, groupId);
    return result.changes > 0;
  }

  /** Mirrors the Postgres players_close_attendance_on_deactivation trigger (#231). */
  private closeAttendanceOnDeactivation(playerId: string, groupId: string) {
    this.db
      .prepare(`
          UPDATE session_attendance
          SET left_round = (
            SELECT COALESCE(s.current_round_number + 1, 1)
            FROM sessions s
            WHERE s.id = session_attendance.session_id
          )
          WHERE player_id = ?
            AND left_round IS NULL
            AND session_id IN (
              SELECT id FROM sessions WHERE group_id = ? AND status = 'active'
            )
      `)
      .run(playerId, groupId);
  }

  private mapPlayerRecord(row: PlayerRow): PlayerRecord {
    return {
      id: row.id,
      groupId: row.group_id,
      name: row.name,
      initialRating: row.initial_rating,
      rating: row.rating,
      ratedGamesPlayed: row.rated_games_played,
      active: Boolean(row.active),
      accountId: row.account_id,
      username: row.username ?? null,
      isPublic: row.is_public !== undefined && row.is_public !== null ? Boolean(row.is_public) : true,
    };
  }

  async listPlayerSessionHistory(accountId: string): Promise<readonly PlayerSessionHistoryRecord[]> {
    const rows = this.db.prepare(`
      SELECT s.id AS session_id, g.id AS group_id, g.name AS group_name,
        s.started_at, s.type,
        SUM(CASE WHEN (mp.team = 1 AND m.team1_score > m.team2_score) OR (mp.team = 2 AND m.team2_score > m.team1_score) THEN 1 ELSE 0 END) AS wins,
        SUM(CASE WHEN (mp.team = 1 AND m.team1_score < m.team2_score) OR (mp.team = 2 AND m.team2_score < m.team1_score) THEN 1 ELSE 0 END) AS losses,
        COALESCE((
          SELECT mp2.rating_after FROM match_players mp2
          JOIN matches m2 ON m2.id = mp2.match_id
          JOIN rounds r2 ON r2.id = m2.round_id
          WHERE mp2.player_id = p.id AND r2.session_id = s.id AND m2.status = 'completed'
            AND mp2.rating_after IS NOT NULL AND m2.rated = 1
          ORDER BY m2.completed_at DESC, m2.id DESC LIMIT 1
        ), (
          SELECT history_mp.rating_after FROM players history_player
          JOIN match_players history_mp ON history_mp.player_id = history_player.id
          JOIN matches history_match ON history_match.id = history_mp.match_id
          WHERE history_player.account_id = p.account_id
            AND history_match.status = 'completed' AND history_match.rated = 1
            AND history_mp.rating_after IS NOT NULL AND history_match.completed_at <= s.started_at
          ORDER BY history_match.completed_at DESC, history_match.id DESC LIMIT 1
        ), acc.initial_rating, p.initial_rating) AS rating
      FROM players p
      JOIN groups g ON g.id = p.group_id
      LEFT JOIN player_accounts acc ON acc.id = p.account_id
      JOIN session_attendance sa ON sa.player_id = p.id
      JOIN sessions s ON s.id = sa.session_id
      LEFT JOIN rounds r ON r.session_id = s.id
      LEFT JOIN matches m ON m.round_id = r.id AND m.status = 'completed'
      LEFT JOIN match_players mp ON mp.match_id = m.id AND mp.player_id = p.id
      WHERE p.account_id = ?
      GROUP BY p.id, s.id, g.id
      ORDER BY s.started_at DESC
    `).all(accountId) as unknown as {
      session_id: string; group_id: string; group_name: string; started_at: string; type?: string | null;
      wins: number | null; losses: number | null; rating: number;
    }[];
    return rows.map((row) => ({
      sessionId: row.session_id,
      groupId: row.group_id,
      groupName: row.group_name,
      startedAt: new Date(row.started_at),
      wins: row.wins ?? 0,
      losses: row.losses ?? 0,
      rating: row.rating,
      type: (row.type as SessionType) ?? "regular",
    }));
  }

  async listPlayerRecapMatches(_accountId: string, _year: number): Promise<readonly PlayerRecapMatch[]> {
    return [];
  }

  async listGroupRecapMatches(_groupId: string, _year: number): Promise<readonly GroupRecapMatch[]> {
    return [];
  }

  async updateGroupVisibility(groupId: string, isPublic: boolean): Promise<void> {
    this.db.prepare("UPDATE groups SET is_public = ? WHERE id = ?").run(isPublic ? 1 : 0, groupId);
  }

  async updateGroupName(groupId: string, name: string): Promise<void> {
    this.db.prepare("UPDATE groups SET name = ? WHERE id = ?").run(name, groupId);
  }

  async updateGroupOrganizerPermissions(groupId: string, permissions: GroupOrganizerPermissions): Promise<void> {
    this.db.prepare("UPDATE groups SET organizer_permissions = ? WHERE id = ?").run(JSON.stringify(permissions), groupId);
  }

  async deleteGroup(groupId: string): Promise<void> {
    this.db.prepare("DELETE FROM groups WHERE id = ?").run(groupId);
    this.db.prepare("DELETE FROM group_organizers WHERE group_id = ?").run(groupId);
    this.db.prepare("DELETE FROM players WHERE group_id = ?").run(groupId);
    this.db.prepare("DELETE FROM sessions WHERE group_id = ?").run(groupId);
  }

  async insertGroup(group: GroupRecord): Promise<void> {
    this.db
      .prepare(
        "INSERT INTO groups (id, name, created_at, is_public, owner_account_id, organizer_permissions) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .run(
        group.id,
        group.name,
        group.createdAt.toISOString(),
        group.isPublic ? 1 : 0,
        group.ownerAccountId ?? null,
        JSON.stringify(group.organizerPermissions ?? DEFAULT_GROUP_ORGANIZER_PERMISSIONS),
      );
  }

  async lockPartnerRequests(sessionId: string): Promise<void> { void sessionId; }
  async lockGroupSessionStart(groupId: string): Promise<void> { void groupId; }
  private mapPartnerRequest(row: Record<string, unknown>): PartnerRequestRecord {
    return { id: String(row.id), sessionId: String(row.session_id), requesterPlayerId: String(row.requester_player_id), partnerPlayerId: String(row.partner_player_id),
      status: row.status as PartnerRequestRecord["status"], createdAt: new Date(String(row.created_at)), resolvedAt: row.resolved_at ? new Date(String(row.resolved_at)) : null, version: Number(row.version) };
  }
  async listPartnerRequests(sessionId: string): Promise<readonly PartnerRequestRecord[]> {
    return this.db.prepare("SELECT * FROM session_partner_requests WHERE session_id = ? ORDER BY (status='pending') DESC, created_at DESC, id DESC").all(sessionId).map(row => this.mapPartnerRequest(row));
  }
  async getPartnerRequest(requestId: string): Promise<PartnerRequestRecord | null> {
    const row = this.db.prepare("SELECT * FROM session_partner_requests WHERE id = ?").get(requestId);
    return row ? this.mapPartnerRequest(row) : null;
  }
  async insertPartnerRequest(request: PartnerRequestRecord): Promise<void> {
    this.db.prepare("INSERT INTO session_partner_requests (id,session_id,requester_player_id,partner_player_id,status,created_at,resolved_at,version) VALUES (?,?,?,?,?,?,?,?)")
      .run(request.id, request.sessionId, request.requesterPlayerId, request.partnerPlayerId, request.status, request.createdAt.toISOString(), request.resolvedAt?.toISOString() ?? null, request.version);
  }
  async updatePartnerRequest(request: PartnerRequestRecord, expectedVersion: number): Promise<PartnerRequestRecord> {
    const version = expectedVersion + 1;
    const result = this.db.prepare("UPDATE session_partner_requests SET status = ?, resolved_at = ?, version = ? WHERE id = ? AND session_id = ? AND version = ?")
      .run(request.status, request.resolvedAt?.toISOString() ?? null, version, request.id, request.sessionId, expectedVersion);
    if (!result.changes) throw new RepositoryConflictError();
    return { ...request, version };
  }

  async getSession(sessionId: string): Promise<SessionRecord | null> {
    const row = this.db
      .prepare("SELECT * FROM sessions WHERE id = ?")
      .get(sessionId) as SessionRow | undefined;
    if (!row) return null;
    return {
      id: row.id,
      groupId: row.group_id,
      courtCount: row.court_count,
      stayTogetherPairs: JSON.parse(row.stay_together_pairs ?? "[]"),
      courtPlayerCounts: JSON.parse(row.court_player_counts).length ? JSON.parse(row.court_player_counts) as (2 | 3 | 4)[] : undefined,
      status: row.status,
      currentRoundNumber: row.current_round_number,
      startedAt: new Date(row.started_at),
      endedAt: row.ended_at ? new Date(row.ended_at) : null,
      version: row.version,
      type: (row.type as SessionType) ?? "regular",
      name: row.name ?? null,
    };
  }

  async listSessions(groupId: string): Promise<readonly SessionRecord[]> {
    const rows = this.db
      .prepare("SELECT * FROM sessions WHERE group_id = ? ORDER BY started_at DESC")
      .all(groupId) as unknown as SessionRow[];
    return rows.map((row) => ({
      id: row.id,
      groupId: row.group_id,
      courtCount: row.court_count,
      stayTogetherPairs: JSON.parse(row.stay_together_pairs ?? "[]"),
      courtPlayerCounts: JSON.parse(row.court_player_counts).length ? JSON.parse(row.court_player_counts) as (2 | 3 | 4)[] : undefined,
      status: row.status,
      currentRoundNumber: row.current_round_number,
      startedAt: new Date(row.started_at),
      endedAt: row.ended_at ? new Date(row.ended_at) : null,
      version: row.version,
      type: (row.type as SessionType) ?? "regular",
      name: row.name ?? null,
    }));
  }

  async updateSessionName(sessionId: string, name: string): Promise<void> {
    this.db
      .prepare("UPDATE sessions SET name = ? WHERE id = ?")
      .run(name, sessionId);
  }

  async deleteSession(sessionId: string, groupId: string): Promise<void> {
    const roundRows = this.db.prepare("SELECT id FROM rounds WHERE session_id = ?").all(sessionId) as { id: string }[];
    for (const round of roundRows) {
      const matchRows = this.db.prepare("SELECT id FROM matches WHERE round_id = ?").all(round.id) as { id: string }[];
      for (const match of matchRows) {
        this.db.prepare("DELETE FROM match_players WHERE match_id = ?").run(match.id);
      }
      this.db.prepare("DELETE FROM matches WHERE round_id = ?").run(round.id);
      this.db.prepare("DELETE FROM round_sits WHERE round_id = ?").run(round.id);
    }
    this.db.prepare("DELETE FROM rounds WHERE session_id = ?").run(sessionId);
    this.db.prepare("DELETE FROM session_attendance WHERE session_id = ?").run(sessionId);
    this.db.prepare("DELETE FROM sessions WHERE id = ? AND group_id = ?").run(sessionId, groupId);
  }

  async listPlayers(groupId?: string, options?: { includeInactive?: boolean }): Promise<readonly PlayerRecord[]> {
    const whereConditions: string[] = [];
    const params: (string | number)[] = [];
    if (groupId) {
      whereConditions.push("p.group_id = ?");
      params.push(groupId);
    } else {
      whereConditions.push("p.group_id IS NOT NULL");
    }
    if (!options?.includeInactive) {
      whereConditions.push("p.active = 1");
    }
    const whereClause = whereConditions.join(" AND ");
    const rows = this.db
      .prepare(`
        SELECT p.*,
               a.username AS username,
               COALESCE(a.name, p.name) AS name,
               COALESCE(a.rating, p.rating) AS rating,
               COALESCE(a.rated_games_played, p.rated_games_played) AS rated_games_played
        FROM players p
        LEFT JOIN player_accounts a ON a.id = p.account_id
        WHERE ${whereClause}
        ORDER BY p.created_at, p.id
      `)
      .all(...params) as unknown as PlayerRow[];
    return rows.map((row) => this.mapPlayerRecord(row));
  }

  async createPlayer(player: PlayerRecord): Promise<void> {
    this.db
      .prepare(
        "INSERT INTO players (id, group_id, name, gender, initial_rating, rating, rated_games_played, active, account_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .run(
        player.id,
        player.groupId,
        player.name,
        player.gender ?? null,
        player.initialRating,
        player.rating,
        player.ratedGamesPlayed,
        player.active ? 1 : 0,
        player.accountId ?? null,
        new Date().toISOString(),
      );
  }

  async updatePlayer(player: Partial<PlayerRecord> & { id: string; groupId: string }): Promise<void> {
    if (player.name !== undefined) {
      this.db
        .prepare("UPDATE players SET name = ? WHERE id = ? AND group_id = ?")
        .run(player.name, player.id, player.groupId);
    }
    if (player.gender !== undefined) {
      this.db
        .prepare("UPDATE players SET gender = ? WHERE id = ? AND group_id = ?")
        .run(player.gender ?? null, player.id, player.groupId);
    }
    if (player.active !== undefined) {
      const wasActive = (this.db
        .prepare("SELECT active FROM players WHERE id = ? AND group_id = ?")
        .get(player.id, player.groupId) as { active: number } | undefined)?.active === 1;
      this.db
        .prepare("UPDATE players SET active = ? WHERE id = ? AND group_id = ?")
        .run(player.active ? 1 : 0, player.id, player.groupId);
      if (wasActive && !player.active) this.closeAttendanceOnDeactivation(player.id, player.groupId);
    }
    if (player.initialRating !== undefined) {
      this.db
        .prepare("UPDATE players SET initial_rating = ? WHERE id = ? AND group_id = ?")
        .run(player.initialRating, player.id, player.groupId);
      const row = this.db
        .prepare("SELECT account_id FROM players WHERE id = ? AND group_id = ?")
        .get(player.id, player.groupId) as { account_id: string | null } | undefined;
      if (row?.account_id) {
        this.db.prepare("UPDATE player_accounts SET initial_rating = ? WHERE id = ?").run(player.initialRating, row.account_id);
        this.db.prepare("UPDATE players SET initial_rating = ? WHERE account_id = ?").run(player.initialRating, row.account_id);
      }
    }
  }

  async removePlayerFromGroup(playerId: string, groupId: string): Promise<boolean> {
    const player = this.db
      .prepare("SELECT account_id, rated_games_played FROM players WHERE id = ? AND group_id = ?")
      .get(playerId, groupId) as { account_id: string | null; rated_games_played: number } | undefined;
    if (!player) return false;
    const accountId = player.account_id;
    if (accountId) {
      const isOwner = this.db
        .prepare("SELECT 1 FROM groups WHERE id = ? AND owner_account_id = ?")
        .get(groupId, accountId);
      if (isOwner) return false;
      this.db
        .prepare("DELETE FROM group_organizers WHERE group_id = ? AND account_id = ?")
        .run(groupId, accountId);
    }

    if (!accountId) {
      const match = this.db
        .prepare("SELECT 1 FROM match_players WHERE player_id = ? LIMIT 1")
        .get(playerId);
      const gamesPlayed = player.rated_games_played ?? 0;
      if (!match && gamesPlayed === 0) {
        this.db.prepare("DELETE FROM round_sits WHERE player_id = ?").run(playerId);
        this.db.prepare("DELETE FROM session_attendance WHERE player_id = ?").run(playerId);
        const result = this.db
          .prepare("DELETE FROM players WHERE id = ? AND group_id = ?")
          .run(playerId, groupId);
        return result.changes > 0;
      }
    }

    const result = this.db
      .prepare("UPDATE players SET active = 0 WHERE id = ? AND group_id = ?")
      .run(playerId, groupId);
    if (result.changes > 0) {
      this.db
        .prepare(`
          UPDATE session_attendance
          SET left_round = (
            SELECT COALESCE(s.current_round_number + 1, 1)
            FROM sessions s
            WHERE s.id = session_attendance.session_id
          )
          WHERE player_id = ?
            AND left_round IS NULL
            AND session_id IN (
              SELECT id FROM sessions WHERE group_id = ? AND status = 'active'
            )
        `)
        .run(playerId, groupId);
    }
    return result.changes > 0;
  }

  async deletePlayer(playerId: string, groupId: string): Promise<void> {
    await this.removePlayerFromGroup(playerId, groupId);
  }

  async mergeGuestPlayers(
    groupId: string,
    targetPlayerId: string,
    sourcePlayerIds: readonly string[],
    mergedName: string,
  ): Promise<PlayerRecord> {
    const target = this.db
      .prepare("SELECT * FROM players WHERE id = ? AND group_id = ?")
      .get(targetPlayerId, groupId) as PlayerRow | undefined;
    if (!target || target.account_id !== null) {
      throw new Error("Target player is not a valid guest player in this group.");
    }

    for (const sId of sourcePlayerIds) {
      if (sId === targetPlayerId) continue;
      const sPlayer = this.db
        .prepare("SELECT * FROM players WHERE id = ? AND group_id = ?")
        .get(sId, groupId) as PlayerRow | undefined;
      if (!sPlayer || sPlayer.account_id !== null) {
        throw new Error("One or more players to merge are not valid guest players in this group.");
      }

      // session_attendance
      const sAttendances = this.db
        .prepare("SELECT * FROM session_attendance WHERE player_id = ?")
        .all(sId) as unknown as AttendanceRow[];
      for (const sa of sAttendances) {
        const targetAtt = this.db
          .prepare("SELECT * FROM session_attendance WHERE session_id = ? AND player_id = ?")
          .get(sa.session_id, targetPlayerId) as AttendanceRow | undefined;
        if (targetAtt) {
          const minJoined = Math.min(targetAtt.joined_round, sa.joined_round);
          const mergedLeft =
            targetAtt.left_round === null || sa.left_round === null
              ? null
              : Math.max(targetAtt.left_round, sa.left_round);
          this.db
            .prepare("UPDATE session_attendance SET joined_round = ?, left_round = ? WHERE session_id = ? AND player_id = ?")
            .run(minJoined, mergedLeft, sa.session_id, targetPlayerId);
          this.db
            .prepare("DELETE FROM session_attendance WHERE session_id = ? AND player_id = ?")
            .run(sa.session_id, sId);
        } else {
          this.db
            .prepare("UPDATE session_attendance SET player_id = ? WHERE session_id = ? AND player_id = ?")
            .run(targetPlayerId, sa.session_id, sId);
        }
      }

      // match_players
      const sMatches = this.db
        .prepare("SELECT * FROM match_players WHERE player_id = ?")
        .all(sId) as unknown as MatchPlayerRow[];
      for (const sm of sMatches) {
        const targetMp = this.db
          .prepare("SELECT * FROM match_players WHERE match_id = ? AND player_id = ?")
          .get(sm.match_id, targetPlayerId) as MatchPlayerRow | undefined;
        if (targetMp) {
          this.db
            .prepare("DELETE FROM match_players WHERE match_id = ? AND player_id = ?")
            .run(sm.match_id, sId);
        } else {
          this.db
            .prepare("UPDATE match_players SET player_id = ? WHERE match_id = ? AND player_id = ?")
            .run(targetPlayerId, sm.match_id, sId);
        }
      }

      // round_sits
      const sSits = this.db
        .prepare("SELECT * FROM round_sits WHERE player_id = ?")
        .all(sId) as unknown as RoundSitRow[];
      for (const ss of sSits) {
        const targetSit = this.db
          .prepare("SELECT * FROM round_sits WHERE round_id = ? AND player_id = ?")
          .get(ss.round_id, targetPlayerId) as RoundSitRow | undefined;
        if (targetSit) {
          this.db
            .prepare("DELETE FROM round_sits WHERE round_id = ? AND player_id = ?")
            .run(ss.round_id, sId);
        } else {
          this.db
            .prepare("UPDATE round_sits SET player_id = ? WHERE round_id = ? AND player_id = ?")
            .run(targetPlayerId, ss.round_id, sId);
        }
      }

      // delete source player
      this.db
        .prepare("DELETE FROM players WHERE id = ? AND group_id = ? AND account_id IS NULL")
        .run(sId, groupId);
    }

    // update target player name
    this.db
      .prepare("UPDATE players SET name = ? WHERE id = ? AND group_id = ?")
      .run(mergedName.trim(), targetPlayerId, groupId);

    await replayRatings(groupId, this);

    const updated = this.db
      .prepare("SELECT * FROM players WHERE id = ? AND group_id = ?")
      .get(targetPlayerId, groupId) as PlayerRow | undefined;
    if (!updated) throw new Error("Failed to retrieve merged player.");
    return this.mapPlayerRecord(updated);
  }


  async listAttendance(sessionId: string): Promise<readonly AttendanceRecord[]> {
    const rows = this.db
      .prepare("SELECT * FROM session_attendance WHERE session_id = ?")
      .all(sessionId) as unknown as AttendanceRow[];
    return rows.map((row) => ({
      sessionId: row.session_id,
      playerId: row.player_id,
      joinedRound: row.joined_round,
      leftRound: row.left_round,
    }));
  }

  async listLiveStampRounds(sessionId: string): Promise<readonly LiveStampRound[]> {
    return (await this.listStartedRounds(sessionId)).map(({ round, matches }) => ({ round, matches }));
  }

  async listOpenPlaySyncRounds(sessionId: string): Promise<readonly OpenPlaySyncRound[]> {
    return (await this.listStartedRounds(sessionId)).map(({ round, matches, matchPlayers }) => ({ round, matches, matchPlayers }));
  }

  async listStartedRounds(sessionId: string): Promise<readonly StartedRoundRecord[]> {
    const rounds = (this.db
      .prepare("SELECT * FROM rounds WHERE session_id = ? ORDER BY round_number ASC")
      .all(sessionId) as unknown as RoundRow[]).map((row): RoundRecord => ({
      id: row.id,
      sessionId: row.session_id,
      roundNumber: row.round_number,
      status: row.status,
      seed: row.seed,
      scoreBreakdown: JSON.parse(row.score_breakdown) as ScoreBreakdown,
      createdAt: new Date(row.created_at),
      startedAt: new Date(row.started_at),
      completedAt: row.completed_at ? new Date(row.completed_at) : null,
      version: row.version,
    }));

    return rounds.map((round) => {
      const matchRows = this.db
        .prepare("SELECT * FROM matches WHERE round_id = ? ORDER BY court_number ASC")
        .all(round.id) as unknown as MatchRow[];
      const matches: MatchRecord[] = matchRows.map((row) => ({
        id: row.id,
        roundId: row.round_id,
        courtNumber: row.court_number,
        status: row.status,
        team1Score: row.team1_score,
        team2Score: row.team2_score,
        completedAt: row.completed_at ? new Date(row.completed_at) : null,
        version: row.version,
        rated: row.rated === 1,
      }));

      const matchIds = matches.map((m) => m.id);
      let matchPlayers: MatchPlayerRecord[] = [];
      if (matchIds.length > 0) {
        const placeholders = matchIds.map(() => "?").join(",");
        const mpRows = this.db
          .prepare(`SELECT * FROM match_players WHERE match_id IN (${placeholders})`)
          .all(...matchIds) as unknown as MatchPlayerRow[];
        matchPlayers = mpRows.map((row) => ({
          matchId: row.match_id,
          playerId: row.player_id,
          team: row.team,
          ratingBefore: row.rating_before,
          ratingAfter: row.rating_after,
        }));
      }

      const sitRows = this.db
        .prepare("SELECT * FROM round_sits WHERE round_id = ?")
        .all(round.id) as unknown as RoundSitRow[];
      const sits: RoundSitRecord[] = sitRows.map((row) => ({
        roundId: row.round_id,
        playerId: row.player_id,
      }));

      return {
        round,
        matches,
        matchPlayers,
        sits,
      };
    });
  }

  async getRound(roundId: string): Promise<RoundRecord | null> {
    const row = this.db
      .prepare("SELECT * FROM rounds WHERE id = ?")
      .get(roundId) as RoundRow | undefined;
    if (!row) return null;
    return {
      id: row.id,
      sessionId: row.session_id,
      roundNumber: row.round_number,
      status: row.status,
      seed: row.seed,
      scoreBreakdown: JSON.parse(row.score_breakdown) as ScoreBreakdown,
      createdAt: new Date(row.created_at),
      startedAt: new Date(row.started_at),
      completedAt: row.completed_at ? new Date(row.completed_at) : null,
      version: row.version,
    };
  }

  async getRoundCompletionContext(roundId: string): Promise<RoundCompletionContext | null> {
    type CompletionRow = RoundRow & {
      pending_id: string | null; court_number: number; pending_status: MatchRecord["status"];
      team1_score: number | null; team2_score: number | null; pending_completed_at: string | null;
      pending_version: number; rated: number; player_count: number;
    };
    const rows = this.db.prepare(`
      SELECT r.*, m.id AS pending_id, m.court_number, m.status AS pending_status,
             m.team1_score, m.team2_score, m.completed_at AS pending_completed_at,
             m.version AS pending_version, m.rated,
             (SELECT count(*) FROM match_players mp WHERE mp.match_id = m.id) AS player_count
      FROM rounds r LEFT JOIN matches m ON m.round_id = r.id AND m.status = 'pending'
      WHERE r.id = ? ORDER BY m.court_number
    `).all(roundId) as unknown as CompletionRow[];
    const row = rows[0];
    if (!row) return null;
    const round: RoundRecord = { id: row.id, sessionId: row.session_id, roundNumber: row.round_number,
      status: row.status, seed: row.seed, scoreBreakdown: JSON.parse(row.score_breakdown) as ScoreBreakdown,
      createdAt: new Date(row.created_at), startedAt: new Date(row.started_at),
      completedAt: row.completed_at ? new Date(row.completed_at) : null, version: row.version };
    return { round, pendingMatches: rows.flatMap(item => item.pending_id === null ? [] : [{
      match: { id: item.pending_id, roundId: item.id, courtNumber: item.court_number,
        status: item.pending_status, team1Score: item.team1_score, team2Score: item.team2_score,
        completedAt: item.pending_completed_at ? new Date(item.pending_completed_at) : null,
        version: item.pending_version, rated: item.rated === 1 }, playerCount: item.player_count,
    }]) };
  }

  async getMatch(matchId: string): Promise<MatchRecord | null> {
    const row = this.db
      .prepare("SELECT * FROM matches WHERE id = ?")
      .get(matchId) as MatchRow | undefined;
    if (!row) return null;
    return {
      id: row.id,
      roundId: row.round_id,
      courtNumber: row.court_number,
      status: row.status,
      team1Score: row.team1_score,
      team2Score: row.team2_score,
      completedAt: row.completed_at ? new Date(row.completed_at) : null,
      version: row.version,
      rated: row.rated === 1,
    };
  }

  async insertSession(session: SessionRecord, attendance: readonly AttendanceRecord[]): Promise<void> {
    this.db
      .prepare(
        "INSERT INTO sessions (id, group_id, court_count, court_player_counts, stay_together_pairs, status, current_round_number, started_at, ended_at, version, type, name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .run(
        session.id,
        session.groupId,
        session.courtCount,
        JSON.stringify(session.courtPlayerCounts ?? []),
        JSON.stringify(session.stayTogetherPairs ?? []),
        session.status,
        session.currentRoundNumber,
        session.startedAt.toISOString(),
        session.endedAt ? session.endedAt.toISOString() : null,
        session.version,
        session.type ?? "regular",
        session.name ?? null,
      );
    for (const item of attendance) {
      await this.saveAttendance(item);
    }
  }

  async updateSession(session: SessionRecord, expectedVersion: number): Promise<SessionRecord> {
    const result = this.db
      .prepare(
        "UPDATE sessions SET court_count = ?, court_player_counts = ?, stay_together_pairs = ?, status = ?, current_round_number = ?, ended_at = ?, version = ?, name = ? WHERE id = ? AND version = ?",
      )
      .run(
        session.courtCount,
        JSON.stringify(session.courtPlayerCounts ?? []),
        JSON.stringify(session.stayTogetherPairs ?? []),
        session.status,
        session.currentRoundNumber,
        session.endedAt ? session.endedAt.toISOString() : null,
        expectedVersion + 1,
        session.name ?? null,
        session.id,
        expectedVersion,
      );
    if (result.changes === 0) throw new RepositoryConflictError();
    return { ...session, version: expectedVersion + 1 };
  }

  async saveAttendance(attendance: AttendanceRecord): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO session_attendance (session_id, player_id, joined_round, left_round)
         VALUES (?, ?, ?, ?)
         ON CONFLICT (session_id, player_id) DO UPDATE SET
           joined_round = excluded.joined_round,
           left_round = excluded.left_round`,
      )
      .run(
        attendance.sessionId,
        attendance.playerId,
        attendance.joinedRound,
        attendance.leftRound,
      );
  }

  async addRoundSit(roundId: string, playerId: string): Promise<void> {
    this.db
      .prepare(
        `INSERT OR IGNORE INTO round_sits (round_id, player_id)
         VALUES (?, ?)`,
      )
      .run(roundId, playerId);
  }

  async removeRoundSit(roundId: string, playerId: string): Promise<void> {
    this.db
      .prepare("DELETE FROM round_sits WHERE round_id = ? AND player_id = ?")
      .run(roundId, playerId);
  }

  async insertStartedRound(record: StartedRoundRecord): Promise<void> {
    const existing = this.db
      .prepare("SELECT id FROM rounds WHERE id = ?")
      .get(record.round.id);
    if (existing) return;

    this.db
      .prepare(
        "INSERT INTO rounds (id, session_id, round_number, status, seed, score_breakdown, created_at, started_at, completed_at, version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .run(
        record.round.id,
        record.round.sessionId,
        record.round.roundNumber,
        record.round.status,
        record.round.seed,
        JSON.stringify(record.round.scoreBreakdown),
        record.round.createdAt.toISOString(),
        record.round.startedAt.toISOString(),
        record.round.completedAt ? record.round.completedAt.toISOString() : null,
        record.round.version,
      );

    const insertMatch = this.db.prepare(
      "INSERT INTO matches (id, round_id, court_number, status, team1_score, team2_score, completed_at, version, rated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    );
    for (const match of record.matches) {
      insertMatch.run(
        match.id,
        match.roundId,
        match.courtNumber,
        match.status,
        match.team1Score,
        match.team2Score,
        match.completedAt ? match.completedAt.toISOString() : null,
        match.version,
        match.rated === false ? 0 : 1,
      );
    }

    const insertMP = this.db.prepare(
      "INSERT INTO match_players (match_id, player_id, team, rating_before, rating_after) VALUES (?, ?, ?, ?, ?)",
    );
    for (const member of record.matchPlayers) {
      insertMP.run(
        member.matchId,
        member.playerId,
        member.team,
        member.ratingBefore,
        member.ratingAfter,
      );
    }

    const insertSit = this.db.prepare(
      "INSERT INTO round_sits (round_id, player_id) VALUES (?, ?)",
    );
    for (const sit of record.sits) {
      insertSit.run(sit.roundId, sit.playerId);
    }
  }

  async insertMatch(match: MatchRecord, matchPlayers: readonly MatchPlayerRecord[]): Promise<void> {
    this.db.prepare(
      "INSERT INTO matches (id, round_id, court_number, status, team1_score, team2_score, completed_at, version, rated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ).run(
      match.id,
      match.roundId,
      match.courtNumber,
      match.status,
      match.team1Score,
      match.team2Score,
      match.completedAt ? match.completedAt.toISOString() : null,
      match.version,
      match.rated === false ? 0 : 1,
    );
    const insertMP = this.db.prepare(
      "INSERT INTO match_players (match_id, player_id, team, rating_before, rating_after) VALUES (?, ?, ?, ?, ?)",
    );
    for (const member of matchPlayers) {
      insertMP.run(
        member.matchId,
        member.playerId,
        member.team,
        member.ratingBefore,
        member.ratingAfter,
      );
    }
  }

  async updateMatch(match: MatchRecord, expectedVersion: number): Promise<MatchRecord> {
    const result = this.db
      .prepare(
        "UPDATE matches SET status = ?, team1_score = ?, team2_score = ?, completed_at = ?, version = ?, rated = ? WHERE id = ? AND version = ?",
      )
      .run(
        match.status,
        match.team1Score,
        match.team2Score,
        match.completedAt ? match.completedAt.toISOString() : null,
        expectedVersion + 1,
        match.rated === false ? 0 : 1,
        match.id,
        expectedVersion,
      );
    if (result.changes === 0) throw new RepositoryConflictError();
    return { ...match, version: expectedVersion + 1 };
  }

  async getMatchResultContexts(matchIds: readonly string[]): Promise<readonly MatchResultContext[]> {
    if (matchIds.length === 0) return [];
    const rows = this.db.prepare(`
      SELECT m.*, s.group_id, s.id as session_id, r.status as round_status, s.status as session_status
      FROM matches m JOIN rounds r ON r.id=m.round_id JOIN sessions s ON s.id=r.session_id
      WHERE m.id IN (${matchIds.map(() => "?").join(",")})
    `).all(...matchIds) as unknown as (MatchRow & { group_id: string; session_id: string; round_status: MatchResultContext["roundStatus"]; session_status: MatchResultContext["sessionStatus"] })[];
    return rows.map(row => ({ match: { id: row.id, roundId: row.round_id, courtNumber: row.court_number,
      status: row.status, team1Score: row.team1_score, team2Score: row.team2_score,
      completedAt: row.completed_at ? new Date(row.completed_at) : null, version: row.version, rated: row.rated === 1 },
      groupId: row.group_id, sessionId: row.session_id, roundStatus: row.round_status, sessionStatus: row.session_status }));
  }

  async updateMatches(updates: readonly VersionedUpdate<MatchRecord>[]): Promise<readonly MatchRecord[]> {
    if (updates.length === 0) return [];
    if (new Set(updates.map(update => update.record.id)).size !== updates.length) throw new RepositoryConflictError();
    return this.transaction(async () => {
      const saved: MatchRecord[] = [];
      for (const update of updates) saved.push(await this.updateMatch(update.record, update.expectedVersion));
      return saved;
    });
  }

  async updateMatchPlayers(matchId: string, matchPlayers: readonly MatchPlayerRecord[]): Promise<void> {
    this.db.prepare("DELETE FROM match_players WHERE match_id = ?").run(matchId);
    const insert = this.db.prepare(
      "INSERT INTO match_players (match_id, player_id, team, rating_before, rating_after) VALUES (?, ?, ?, ?, ?)",
    );
    for (const member of matchPlayers) {
      insert.run(
        member.matchId,
        member.playerId,
        member.team,
        member.ratingBefore,
        member.ratingAfter,
      );
    }
  }

  async updateRound(round: RoundRecord, expectedVersion: number): Promise<RoundRecord> {
    const result = this.db
      .prepare(
        "UPDATE rounds SET status = ?, completed_at = ?, version = ? WHERE id = ? AND version = ?",
      )
      .run(
        round.status,
        round.completedAt ? round.completedAt.toISOString() : null,
        expectedVersion + 1,
        round.id,
        expectedVersion,
      );
    if (result.changes === 0) throw new RepositoryConflictError();
    return { ...round, version: expectedVersion + 1 };
  }

  async deleteMatch(matchId: string): Promise<void> {
    this.db.prepare("DELETE FROM match_players WHERE match_id = ?").run(matchId);
    this.db.prepare("DELETE FROM matches WHERE id = ?").run(matchId);
  }

  async deleteRound(roundId: string): Promise<void> {
    this.db.prepare("DELETE FROM rounds WHERE id = ?").run(roundId);
  }

  async listReplayMatches(groupId?: string): Promise<readonly ReplayMatch[]> {
    type Row = {
      id: string;
      group_id: string;
      synergy_eligible: number;
      status: string;
      team1_score: number | null;
      team2_score: number | null;
      completed_at: string;
      player_id: string;
      team: number;
    };

    const whereClause = groupId ? "WHERE s.group_id = ?" : "WHERE 1=1";
    const params = groupId ? [groupId] : [];

    const rows = this.db
      .prepare(
        `SELECT m.id, s.group_id, m.status, m.team1_score, m.team2_score,
                m.completed_at, mp.player_id, mp.team, (r.status = 'completed' OR s.type = 'open_play') AS synergy_eligible
         FROM matches m
         JOIN rounds r ON r.id = m.round_id
         JOIN sessions s ON s.id = r.session_id
         JOIN match_players mp ON mp.match_id = m.id
         ${whereClause}
           AND m.status IN ('completed', 'cancelled')
           AND m.rated = 1
           AND m.completed_at IS NOT NULL
         ORDER BY m.completed_at ASC, m.id ASC, mp.team ASC, mp.player_id ASC`,
      )
      .all(...params) as Row[];

    const grouped = new Map<string, Row[]>();
    for (const row of rows) {
      grouped.set(row.id, [...(grouped.get(row.id) ?? []), row]);
    }

    return [...grouped.values()].flatMap((matchRows): ReplayMatch[] => {
      const first = matchRows[0];
      const team1 = matchRows.filter((r) => r.team === 1).map((r) => r.player_id);
      const team2 = matchRows.filter((r) => r.team === 2).map((r) => r.player_id);
      if (team1.length !== 2 || team2.length !== 2 || !first.completed_at) return [];
      return [
        {
          id: first.id,
          groupId: first.group_id,
          synergyEligible: Boolean(first.synergy_eligible),
          status: first.status === "cancelled" ? "cancelled" : "completed",
          completedAt: new Date(first.completed_at),
          team1: [team1[0], team1[1]],
          team2: [team2[0], team2[1]],
          team1Score: first.team1_score ?? 0,
          team2Score: first.team2_score ?? 0,
        },
      ];
    });
  }

  async replaceRatingState(
    groupId: string,
    players: readonly Pick<PlayerRecord, "id" | "rating" | "ratedGamesPlayed">[],
    snapshots: ReadonlyMap<string, readonly RatingSnapshot[]>,
  ): Promise<void> {
    const updateAccount = this.db.prepare(
      "UPDATE player_accounts SET rating = ?, rated_games_played = ? WHERE id = ?",
    );
    const updateMemberships = this.db.prepare(
      "UPDATE players SET rating = ?, rated_games_played = ? WHERE account_id = ?",
    );
    const updatePlayer = this.db.prepare(
      "UPDATE players SET rating = ?, rated_games_played = ? WHERE id = ?",
    );

    for (const player of players) {
      const row = this.db
        .prepare("SELECT account_id FROM players WHERE id = ?")
        .get(player.id) as { account_id: string | null } | undefined;
      const accountId = row?.account_id;
      if (accountId) {
        updateAccount.run(player.rating, player.ratedGamesPlayed, accountId);
        updateMemberships.run(player.rating, player.ratedGamesPlayed, accountId);
      } else {
        updatePlayer.run(player.rating, player.ratedGamesPlayed, player.id);
      }
    }

    const resetWhere = groupId
      ? `WHERE match_id IN (
           SELECT m.id FROM matches m
           JOIN rounds r ON r.id = m.round_id
           JOIN sessions s ON s.id = r.session_id
           WHERE s.group_id = ?
         )`
      : "";
    const resetParams = groupId ? [groupId] : [];

    this.db
      .prepare(
        `UPDATE match_players SET rating_before = NULL, rating_after = NULL ${resetWhere}`,
      )
      .run(...resetParams);

    const updateMP = this.db.prepare(
      "UPDATE match_players SET rating_before = ?, rating_after = ? WHERE match_id = ? AND player_id = ?",
    );
    for (const [matchId, entries] of snapshots) {
      for (const entry of entries) {
        updateMP.run(entry.ratingBefore, entry.ratingAfter, matchId, entry.playerId);
      }
    }
  }

  async lockSynergyState(): Promise<void> { /* Simulations are single threaded. */ }

  async replaceSynergyState(records: readonly PlayerSynergyRecord[]): Promise<void> {
    void records; // Simulation fixtures have no chemistry storage.
  }

  async listPairSynergies(accountIds: readonly string[]): Promise<readonly PlayerSynergyRecord[]> {
    void accountIds;
    return [];
  }

  async getPairSynergy(accountIdA: string, accountIdB: string): Promise<PlayerSynergyRecord | null> {
    void accountIdA;
    void accountIdB;
    return null;
  }

  async getBestPartner(accountId: string): Promise<{ partnerAccountId: string; username: string; synergyScore: number; matchesPlayed: number } | null> {
    void accountId;
    return null;
  }

  async recordMatchesSynergy(pairResults: readonly { accountIdA: string; accountIdB: string; won: boolean }[]): Promise<void> {
    void pairResults;
  }

  async searchPlayerAccounts(query: string, limit: number = 10): Promise<readonly PlayerAccountRecord[]> {
    const trimmed = query.trim().toLowerCase().replace(/^@/, "");
    if (!trimmed) return [];
    const searchTerm = `%${trimmed}%`;
    const rows = this.db.prepare(`
      SELECT id, username, name, gender, is_public, visibility_settings, password_hash, skill_level, initial_rating, rating, rated_games_played, created_at
      FROM player_accounts
      WHERE username LIKE ? OR name LIKE ?
      ORDER BY (lower(username) = ?) DESC, username ASC
      LIMIT ?
    `).all(searchTerm, searchTerm, trimmed, limit) as unknown as PlayerAccountRow[];
    return rows.map((row) => this.mapPlayerAccount(row));
  }

  async listPlayerAccounts(search: string = "", limit: number = 50): Promise<readonly PlayerAccountRecord[]> {
    const trimmed = search.trim().toLowerCase().replace(/^@/, "");
    const searchTerm = `%${trimmed}%`;
    const rows = this.db.prepare(`
      SELECT id, username, name, gender, is_public, visibility_settings, password_hash, skill_level, initial_rating, rating, rated_games_played, created_at
      FROM player_accounts
      WHERE (? = '' OR username LIKE ? OR name LIKE ?)
      ORDER BY (? != '' AND lower(username) = ?) DESC, name ASC, username ASC
      LIMIT ?
    `).all(trimmed, searchTerm, searchTerm, trimmed, trimmed, limit) as unknown as PlayerAccountRow[];
    return rows.map((row) => this.mapPlayerAccount(row));
  }

  async getTournament(tournamentId: string): Promise<TournamentRecord | null> {
    void tournamentId;
    return null;
  }

  async listTournaments(groupId: string): Promise<readonly TournamentRecord[]> {
    void groupId;
    return [];
  }

  async createTournament(tournament: TournamentRecord): Promise<void> {
    void tournament;
  }

  async updateTournament(tournament: TournamentRecord): Promise<void> {
    void tournament;
  }

  async deleteTournament(tournamentId: string, groupId: string): Promise<void> {
    void tournamentId;
    void groupId;
  }

  async listChallengeTemplates(groupId?: string): Promise<readonly ChallengeTemplateRecord[]> {
    void groupId;
    return [];
  }

  async getChallengeTemplate(id: string): Promise<ChallengeTemplateRecord | null> {
    void id;
    return null;
  }

  async getWeeklyTrainingPlan(
    groupId: string,
    year: number,
    weekNumber: number,
  ): Promise<{ plan: GroupTrainingPlanRecord; items: readonly GroupTrainingPlanItemRecord[] } | null> {
    void groupId;
    void year;
    void weekNumber;
    return null;
  }

  async listActiveGroupTrainingPlans(
    groupIds: readonly string[],
  ): Promise<readonly { plan: GroupTrainingPlanRecord; groupName: string; challengeCount: number; completedCount: number }[]> {
    void groupIds;
    return [];
  }

  async createWeeklyTrainingPlan(
    plan: GroupTrainingPlanRecord,
    items: readonly GroupTrainingPlanItemRecord[],
  ): Promise<void> {
    void plan;
    void items;
  }

  async recordTrainingResult(
    result: TrainingResultRecord,
    participants: readonly TrainingResultParticipantRecord[],
  ): Promise<void> {
    void result;
    void participants;
  }

  async listTrainingResultsForChallenge(
    challengeId: string,
    options?: { accountId?: string; playerId?: string; groupId?: string; limit?: number },
  ): Promise<readonly TrainingResultRecord[]> {
    void challengeId;
    void options;
    return [];
  }

  async listTrainingResultsForPlan(planId: string): Promise<readonly TrainingResultRecord[]> {
    void planId;
    return [];
  }

  async getPlayerPersonalBests(
    accountId?: string,
    playerId?: string,
  ): Promise<ReadonlyMap<string, number>> {
    void accountId;
    void playerId;
    return new Map();
  }

  async listAccountTrainingResultsSince(accountId: string, since: Date): Promise<readonly TrainingResultRecord[]> {
    void accountId;
    void since;
    return [];
  }

  async getPlayerLatestTrainingResults(
    accountId?: string,
    playerId?: string,
  ): Promise<ReadonlyMap<string, TrainingResultRecord>> {
    void accountId;
    void playerId;
    return new Map();
  }

  async getPlayerTrainingProgress(
    accountId?: string,
    playerId?: string,
  ): Promise<TrainingProgressSummary> {
    void accountId;
    void playerId;
    return {
      totalCompleted: 0,
      personalBestsCount: 0,
      totalImprovementPoints: 0,
      currentStreakDays: 0,
      currentStreakWeeks: 0,
      totalDaysPracticed: 0,
    };
  }

  async deleteTrainingResult(resultId: string, actorId: string): Promise<boolean> {
    void resultId;
    void actorId;
    return false;
  }

  async updateTrainingResult(
    resultId: string,
    actorId: string,
    updates: {
      readonly scorePrimary: number;
      readonly scoreSecondary?: number | null;
      readonly metricValue: number;
      readonly notes?: string | null;
      readonly recordedAt: Date;
    },
  ): Promise<TrainingResultRecord | null> {
    void resultId;
    void actorId;
    void updates;
    return null;
  }

  async listPendingPartnerTrainingRequests(accountId: string): Promise<readonly PartnerTrainingRequest[]> {
    void accountId;
    return [];
  }

  async respondToPartnerTrainingRequest(
    participantId: string,
    accountId: string,
    decision: "accepted" | "rejected",
  ): Promise<boolean> {
    void participantId;
    void accountId;
    void decision;
    return false;
  }

  async getPersonalWeeklyTrainingPlan(
    accountId: string,
    year: number,
    weekNumber: number,
  ): Promise<{ plan: PersonalTrainingPlanRecord; items: readonly PersonalTrainingPlanItemRecord[] } | null> {
    void accountId;
    void year;
    void weekNumber;
    return null;
  }

  async savePersonalWeeklyTrainingPlan(
    plan: PersonalTrainingPlanRecord,
    items: readonly PersonalTrainingPlanItemRecord[],
  ): Promise<void> {
    void plan;
    void items;
  }

  async listTrainingResultsForPersonalPlan(planId: string): Promise<readonly TrainingResultRecord[]> {
    void planId;
    return [];
  }

  async listPersonalTrainingPlans(
    accountId: string,
  ): Promise<readonly { plan: PersonalTrainingPlanRecord; items: readonly PersonalTrainingPlanItemRecord[]; completedChallengeIds: readonly string[] }[]> {
    void accountId;
    return [];
  }

  async listAccountTrainingResults(
    accountId: string,
    limit?: number,
  ): Promise<readonly TrainingResultRecord[]> {
    void accountId;
    void limit;
    return [];
  }
}
