import type postgres from "postgres";

import type { PostgresRepositories } from "@/lib/db/postgres-repositories";
import type { DomainRepository } from "@/lib/domain/repositories";

/**
 * One area of the Postgres repository (#224). It reads the query handle and the
 * transaction state from the PostgresRepositories it belongs to, so its writes join
 * whatever transaction or savepoint that repository is in, and `transaction` opens one
 * on the whole repository exactly as before.
 */
export abstract class PostgresArea {
  constructor(protected readonly repository: PostgresRepositories) {}

  protected get query(): postgres.Sql {
    return this.repository.query;
  }

  protected get inTransaction(): boolean {
    return this.repository.inTransaction;
  }

  protected transaction<T>(operation: (repository: DomainRepository) => Promise<T>): Promise<T> {
    return this.repository.transaction(operation);
  }
}
