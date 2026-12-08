import { ApiError } from "./api-error";

// SQLSTATE codes the database functions raise on purpose, with their HTTP status.
const STATUS: Record<string, number> = {
  "42501": 403, // permission
  "22023": 400, // invalid input
  P0002: 404, // not found
  "23505": 409, // duplicate
  "23514": 409, // rule violated (last admin, code cap, inactive code)
  "40001": 409, // concurrent edit
  "55P03": 409, // sync already running
};

const GENERIC: Record<number, string> = {
  403: "You do not have permission to perform this action.",
  409: "This change conflicts with existing data.",
  400: "The request contains invalid values.",
};

type DbError = { code?: string; message: string };

/**
 * Turns a Supabase/PostgREST error into an ApiError. Messages written by our own SQL functions
 * are shown to the user; raw Postgres messages ("... violates ...") are replaced by a generic one.
 */
export function fromDbError(error: DbError, fallback: string): ApiError {
  const status = error.code ? STATUS[error.code] : undefined;
  if (!status) {
    console.error(fallback, error);
    return new ApiError(fallback, 500);
  }
  const raw = /violates|duplicate key/i.test(error.message);
  return new ApiError(raw ? GENERIC[status] ?? fallback : error.message, status);
}
