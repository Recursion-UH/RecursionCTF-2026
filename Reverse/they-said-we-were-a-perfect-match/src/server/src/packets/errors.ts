import type { HelloError } from "../protocol/hello.ts";
import type { BroadcastError, SendError } from "../session/sessions.ts";

export type PacketError = HelloError | SendError | BroadcastError;
