import { AppError } from "@/lib/errors/app-error";

/** An expected poll failure; its message is shown to the player as-is (see app/actions/polls.ts). */
export class PollError extends AppError {
  constructor(message: string, status = 400) {
    super(message, status);
    this.name = "PollError";
  }
}
