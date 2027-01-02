import type { RequestReceipt, RequestReceiptRepository } from "@/lib/domain/repositories";
import { InMemoryArea } from "./state";

/** In-memory idempotency keys (#354), the test twin of the Postgres area. */
export class InMemoryRequestReceipts extends InMemoryArea implements RequestReceiptRepository {
  async lockRequestReceipt(accountId: string, key: string): Promise<RequestReceipt | null> {
    return this.state.requestReceipts.find((receipt) => receipt.accountId === accountId && receipt.key === key) ?? null;
  }

  async insertRequestReceipt(receipt: RequestReceipt): Promise<void> {
    this.state.requestReceipts.push(receipt);
    this.repository.writeCount++;
  }
}
