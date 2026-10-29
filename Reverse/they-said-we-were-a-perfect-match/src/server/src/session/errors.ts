import { Schema } from "effect";

export class SessionError extends Schema.TaggedError<
  SessionError,
  { readonly brand: unique symbol }
>()("SessionError", {
  message: Schema.String,
}) {}

export class BroadcastError extends Schema.TaggedError<
  BroadcastError,
  { readonly brand: unique symbol }
>()("BroadcastError", {
  peers: Schema.Array(Schema.Int),
  message: Schema.String,
}) {}
