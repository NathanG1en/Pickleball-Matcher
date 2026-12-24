import { compare, hash } from "bcryptjs";

/** How account passwords are hashed and checked; tests pass a fast fake (#288). */
export interface PasswordHasher {
  hash(password: string): Promise<string>;
  /** Whether `password` matches `passwordHash`; with no hash it still spends the same time and answers false. */
  matches(password: string, passwordHash: string | null | undefined): Promise<boolean>;
}

const PASSWORD_HASH_COST = 12;
/** Compared against when there is no account, so a missing account takes as long as a wrong password. */
const DUMMY_PASSWORD_HASH = "$2b$12$yoKkl6R41eRMnWhvkZXPwee8aIS8qKjN5GbU0DiCsria7Dpjo5rDC";

export const bcryptPasswordHasher: PasswordHasher = {
  hash: (password) => hash(password, PASSWORD_HASH_COST),
  matches: async (password, passwordHash) => {
    const matched = await compare(password, passwordHash ?? DUMMY_PASSWORD_HASH);
    return Boolean(passwordHash) && matched;
  },
};
