import { AppError } from "@/lib/errors/app-error";

export class RepositoryConflictError extends AppError {
  constructor(message = "The record changed before this update was saved.") {
    super(message, 409);
    this.name = "RepositoryConflictError";
  }
}
