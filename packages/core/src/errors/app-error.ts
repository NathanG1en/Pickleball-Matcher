/**
 * Base class for errors this app throws on purpose (#227). Their message is written for
 * players and is safe to show; `httpStatus` is what an HTTP boundary (the poll routes)
 * answers with. Database, driver and system errors never extend this.
 */
export class AppError extends Error {
  readonly httpStatus: number;

  constructor(message: string, httpStatus = 400) {
    super(message);
    this.name = "AppError";
    this.httpStatus = httpStatus;
  }
}
