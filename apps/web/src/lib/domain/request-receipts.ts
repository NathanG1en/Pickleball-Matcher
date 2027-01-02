import { conflict } from "@/lib/domain/errors";
import type { RequestReceiptRepository } from "@/lib/domain/repositories";

/** Who sent a write and the key they will reuse if they have to send it again (#354). */
export interface WriteRequest {
  readonly accountId: string;
  readonly key: string;
}

export type ReceiptAction = "submit_game" | "record_result" | "complete_round" | "advance_round" | "save_quick_session";

/**
 * Runs a write at most once per key. Call it first thing inside the write's transaction: the
 * receipt commits or rolls back with the write, so a refused write can be sent again, and a
 * repeat that arrives while the first is running waits for it. A repeat gets `repeat`'s answer.
 */
export async function oncePerRequest<T>(
  repository: RequestReceiptRepository,
  request: WriteRequest | undefined,
  action: ReceiptAction,
  steps: {
    readonly run: () => Promise<T>;
    /** The id of what was written, kept for a repeat. */
    readonly subject: (result: T) => string;
    readonly repeat: (subjectId: string) => Promise<T>;
  },
): Promise<T> {
  if (!request) return steps.run();
  const receipt = await repository.lockRequestReceipt(request.accountId, request.key);
  if (receipt) {
    if (receipt.action !== action) conflict("That request key was already used for something else.");
    return steps.repeat(receipt.subjectId);
  }
  const result = await steps.run();
  await repository.insertRequestReceipt({ ...request, action, subjectId: steps.subject(result) });
  return result;
}
