import type { BackendError } from "@/types";

export class AppError extends Error {
  readonly kind: string;

  constructor(kind: string, message: string) {
    super(message);
    this.name = "AppError";
    this.kind = kind;
  }
}

function isBackendError(value: unknown): value is BackendError {
  return (
    typeof value === "object" &&
    value !== null &&
    "kind" in value &&
    "message" in value &&
    typeof (value as BackendError).kind === "string" &&
    typeof (value as BackendError).message === "string"
  );
}

export function normalizeError(error: unknown): AppError {
  if (error instanceof AppError) return error;

  if (isBackendError(error)) {
    return new AppError(error.kind, error.message);
  }

  if (error instanceof Error) {
    return new AppError("unknown", error.message);
  }

  if (typeof error === "string") {
    return new AppError("unknown", error);
  }

  return new AppError("unknown", "Something went wrong. Please try again.");
}
