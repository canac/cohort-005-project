import type { BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import type * as schema from "~/db/schema";

export type Db = BetterSQLite3Database<typeof schema>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type Queryable = Db | Tx;

export type LessonWriteFailure = "not-enrolled" | "unknown-lesson";
export type WatchWriteFailure = LessonWriteFailure | "negative-position";
export type QuizWriteFailure = "not-enrolled" | "unknown-quiz";
export type WriteFailure = WatchWriteFailure | QuizWriteFailure;

export type WriteResult<T, F extends WriteFailure = WriteFailure> =
  { ok: true; value: T } | { ok: false; reason: F };
