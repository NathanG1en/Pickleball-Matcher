import { PostgresArea } from "@/lib/db/postgres-area";
import type { RequestReceipt, RequestReceiptRepository } from "@/lib/domain/repositories";

/** Idempotency keys already used, in Postgres (#354). */
export class PostgresRequestReceipts extends PostgresArea implements RequestReceiptRepository {
  async lockRequestReceipt(accountId: string, key: string): Promise<RequestReceipt | null> {
    if (!this.inTransaction) throw new Error("Request receipts require a transaction.");
    await this.query`select pg_advisory_xact_lock(hashtextextended('pickleball:request:' || ${accountId} || ':' || ${key}, 0))`;
    const rows = await this.query<{ action: string; subject_id: string }[]>`
      select action, subject_id from request_receipts where account_id = ${accountId} and request_key = ${key}
    `;
    return rows[0] ? { accountId, key, action: rows[0].action, subjectId: rows[0].subject_id } : null;
  }

  async insertRequestReceipt(receipt: RequestReceipt): Promise<void> {
    await this.query`
      insert into request_receipts (account_id, request_key, action, subject_id)
      values (${receipt.accountId}, ${receipt.key}, ${receipt.action}, ${receipt.subjectId})
    `;
  }
}
