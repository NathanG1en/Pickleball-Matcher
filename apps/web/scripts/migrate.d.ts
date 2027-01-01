export const MIGRATION_LOCK_KEY: number;

export function resolveMigrationConnectionString(
  env: Record<string, string | undefined>,
  options?: { isTest?: boolean }
): string;

export function runMigrations(options: {
  sql: {
    begin: <T>(fn: (tx: unknown) => Promise<T>) => Promise<T>;
  };
  migrationsDir?: string;
  isReset?: boolean;
  logger?: Pick<Console, "log">;
}): Promise<{ appliedCount: number; appliedFiles: string[] }>;
