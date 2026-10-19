import { Schema } from "effect";

export class ArchiveError extends Schema.TaggedError<ArchiveError>()(
  "ArchiveError",
  {
    message: Schema.String,
  },
) {}

export class GameError extends Schema.TaggedError<GameError>()("GameError", {
  message: Schema.String,
}) {}

export class NativeError extends Schema.TaggedError<NativeError>()(
  "NativeError",
  {
    message: Schema.String,
    cause: Schema.optionalKey(Schema.Defect()),
  },
) {}

export class LibraryError extends Schema.TaggedError<LibraryError>()(
  "LibraryError",
  {
    message: Schema.String,
    tone: Schema.Literals(["warn", "bad"]),
    cause: Schema.optionalKey(Schema.Defect()),
  },
) {}
