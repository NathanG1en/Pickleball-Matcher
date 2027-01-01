import type {
  EmailVerificationTokenRecord,
  PasswordResetTokenRecord,
  PlayerAccountRecord,
  PlayerGender,
  ProfileVisibilitySettings,
  OAuthAccountRecord,
} from "@/lib/domain/types";
import type { IdentityRepository } from "@/lib/domain/repositories";
import { withoutPrivateAccountFields, InMemoryArea } from "./state";

/** In-memory player accounts, sign-in tokens and OAuth links (#290), the test twin of the Postgres area. */
export class InMemoryIdentityRepository extends InMemoryArea implements IdentityRepository {
  async getPlayerAccount(accountId: string) {
    return this.state.playerAccounts.find((account) => account.id === accountId) ?? null;
  }

  async getPlayerAccountByUsername(username: string) {
    const normalized = username.trim().toLowerCase();
    return this.state.playerAccounts.find((account) => account.username.toLowerCase() === normalized) ?? null;
  }

  async getPlayerAccountByEmail(email: string) {
    const normalized = email.trim().toLowerCase();
    return this.state.playerAccounts.find((account) => account.email?.trim().toLowerCase() === normalized) ?? null;
  }

  async lockPlayerAccount(accountId: string) {
    return this.repository.getPlayerAccount(accountId);
  }

  async createPlayerAccount(account: PlayerAccountRecord) {
    const username = account.username.trim().toLowerCase();
    if (this.state.playerAccounts.some((item) => item.username.trim().toLowerCase() === username)) {
      throw new Error("Username already exists");
    }
    if (account.email) {
      const emailNorm = account.email.trim().toLowerCase();
      if (this.state.playerAccounts.some((item) => item.email?.trim().toLowerCase() === emailNorm)) {
        throw new Error("Email already exists");
      }
    }
    this.state.playerAccounts.push(structuredClone({ ...account, username }));
  }

  async deletePlayerAccount(accountId: string) {
    const index = this.state.playerAccounts.findIndex((item) => item.id === accountId);
    if (index === -1) return false;
    this.state.playerAccounts.splice(index, 1);
    this.state.oauthAccounts = this.state.oauthAccounts.filter((item) => item.accountId !== accountId);
    this.state.passwordResetTokens = this.state.passwordResetTokens.filter((item) => item.accountId !== accountId);
    this.state.emailVerificationTokens = this.state.emailVerificationTokens.filter((item) => item.accountId !== accountId);
    this.state.players = this.state.players.map((player) =>
      player.accountId === accountId ? { ...player, accountId: null } : player,
    );
    this.state.groups = this.state.groups.map((group) =>
      group.ownerAccountId === accountId ? { ...group, ownerAccountId: null } : group,
    );
    return true;
  }

  async updatePlayerAccountName(accountId: string, name: string) {
    const account = this.state.playerAccounts.find((item) => item.id === accountId);
    if (!account) return;
    account.name = name;
    this.state.players = this.state.players.map((player) =>
      player.accountId === accountId ? { ...player, name } : player,
    );
  }

  async updatePlayerAccountUsername(accountId: string, username: string) {
    const normalized = username.trim().toLowerCase();
    const existing = this.state.playerAccounts.find(
      (account) => account.username.toLowerCase() === normalized && account.id !== accountId,
    );
    if (existing) {
      throw new Error("Username already exists");
    }
    const account = this.state.playerAccounts.find((item) => item.id === accountId);
    if (!account) return;
    (account as { username: string }).username = normalized;
  }

  async updatePlayerAccountGender(accountId: string, gender: PlayerGender) {
    const account = this.state.playerAccounts.find((item) => item.id === accountId);
    if (!account) return;
    account.gender = gender;
    this.state.players = this.state.players.map((player) =>
      player.accountId === accountId ? { ...player, gender } : player,
    );
  }

  async updatePlayerAccountAvatar(accountId: string, avatarColor: string | null, avatarIcon: string | null) {
    const account = this.state.playerAccounts.find((item) => item.id === accountId);
    if (!account) return;
    account.avatarColor = avatarColor;
    account.avatarIcon = avatarIcon;
    this.state.players = this.state.players.map((player) =>
      player.accountId === accountId ? { ...player, avatarColor, avatarIcon } : player,
    );
    this.repository.writeCount += 1;
  }

  async updatePlayerAccountUiPreferences(
    accountId: string,
    uiPreferences: import("@/lib/preferences/ui-preferences").ResolvedUiPreferences,
  ) {
    const index = this.state.playerAccounts.findIndex((item) => item.id === accountId);
    if (index === -1) return;
    this.state.playerAccounts[index] = {
      ...this.state.playerAccounts[index],
      uiPreferences: structuredClone(uiPreferences),
    };
    this.repository.writeCount += 1;
  }

  async updatePlayerAccountEmail(accountId: string, email: string | null, emailVerified: boolean) {
    const account = this.state.playerAccounts.find((item) => item.id === accountId);
    if (!account) return;
    account.email = email ? email.trim().toLowerCase() : null;
    account.emailVerified = emailVerified;
    this.repository.writeCount += 1;
  }

  async updatePlayerAccountPassword(accountId: string, passwordHash: string) {
    const account = this.state.playerAccounts.find((item) => item.id === accountId);
    if (!account) return;
    (account as { passwordHash: string }).passwordHash = passwordHash;
    this.repository.sessionVersions.set(accountId, (this.repository.sessionVersions.get(accountId) ?? 0) + 1);
    this.repository.writeCount += 1;
  }

  async getPlayerSessionVersion(accountId: string): Promise<number | null> {
    if (!this.state.playerAccounts.some((item) => item.id === accountId)) return null;
    return this.repository.sessionVersions.get(accountId) ?? 0;
  }

  async createPasswordResetToken(token: PasswordResetTokenRecord) {
    this.state.passwordResetTokens.push(structuredClone(token));
    this.repository.writeCount += 1;
  }

  async getPasswordResetToken(tokenHash: string) {
    return this.state.passwordResetTokens.find((t) => t.tokenHash === tokenHash) ?? null;
  }

  async deletePasswordResetToken(id: string) {
    const before = this.state.passwordResetTokens.length;
    this.state.passwordResetTokens = this.state.passwordResetTokens.filter((t) => t.id !== id);
    this.repository.writeCount += 1;
    return this.state.passwordResetTokens.length < before;
  }

  async deletePasswordResetTokensForAccount(accountId: string) {
    this.state.passwordResetTokens = this.state.passwordResetTokens.filter((t) => t.accountId !== accountId);
    this.repository.writeCount += 1;
  }

  async createEmailVerificationToken(token: EmailVerificationTokenRecord) {
    this.state.emailVerificationTokens.push(structuredClone(token));
    this.repository.writeCount += 1;
  }

  async getEmailVerificationToken(tokenHash: string) {
    return this.state.emailVerificationTokens.find((t) => t.tokenHash === tokenHash) ?? null;
  }

  async deleteEmailVerificationToken(id: string) {
    const before = this.state.emailVerificationTokens.length;
    this.state.emailVerificationTokens = this.state.emailVerificationTokens.filter((t) => t.id !== id);
    this.repository.writeCount += 1;
    return this.state.emailVerificationTokens.length < before;
  }

  async deleteEmailVerificationTokensForAccount(accountId: string) {
    this.state.emailVerificationTokens = this.state.emailVerificationTokens.filter((t) => t.accountId !== accountId);
    this.repository.writeCount += 1;
  }

  async createOAuthAccount(account: OAuthAccountRecord) {
    const existingIndex = this.state.oauthAccounts.findIndex(
      (a) => a.provider === account.provider && a.providerUserId === account.providerUserId,
    );
    if (existingIndex >= 0) {
      this.state.oauthAccounts[existingIndex] = structuredClone(account);
    } else {
      this.state.oauthAccounts.push(structuredClone(account));
    }
    this.repository.writeCount += 1;
  }

  async getOAuthAccount(provider: string, providerUserId: string) {
    return (
      this.state.oauthAccounts.find(
        (a) => a.provider === provider && a.providerUserId === providerUserId,
      ) ?? null
    );
  }

  async listOAuthAccountsForPlayer(accountId: string) {
    return this.state.oauthAccounts.filter((a) => a.accountId === accountId);
  }

  async updatePlayerPrivacy(accountId: string, isPublic: boolean, visibilitySettings?: ProfileVisibilitySettings): Promise<void> {
    const account = this.state.playerAccounts.find((a) => a.id === accountId);
    if (account) {
      (account as { isPublic?: boolean }).isPublic = isPublic;
      if (visibilitySettings) {
        (account as { visibilitySettings?: ProfileVisibilitySettings }).visibilitySettings = visibilitySettings;
      }
      this.repository.writeCount += 1;
    }
  }

  async searchPlayerAccounts(query: string, limit: number = 10): Promise<readonly PlayerAccountRecord[]> {
    const trimmed = query.trim().toLowerCase().replace(/^@/, "");
    if (!trimmed) return [];
    return this.state.playerAccounts
      .filter((a) => a.username.toLowerCase().includes(trimmed) || a.name.toLowerCase().includes(trimmed))
      .slice(0, limit)
      .map(withoutPrivateAccountFields);
  }

  async listPlayerAccounts(search: string = "", limit: number = 50): Promise<readonly PlayerAccountRecord[]> {
    const trimmed = search.trim().toLowerCase().replace(/^@/, "");
    return structuredClone(
      this.state.playerAccounts
        .filter((a) => !trimmed || a.username.toLowerCase().includes(trimmed) || a.name.toLowerCase().includes(trimmed))
        .sort((a, b) => a.name.localeCompare(b.name))
        .slice(0, limit)
        .map(withoutPrivateAccountFields)
    );
  }
}
