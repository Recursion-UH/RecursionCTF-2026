import { Clock, Context, Effect, HashMap, Layer, Option, Ref } from "effect";
import type { PeerId } from "../transport.ts";

const BROWSE_INTERVAL_MS = 100;
const WANT_BURST = 128;
const WANT_REFILL = 32;
const WANT_REFILL_INTERVAL_MS = 1000;
const FRAME_PER_SECOND = 256;
const FRAME_BURST = 128;
const FRAME_ABUSE_LIMIT = 512;
const FRAME_ABUSE_WINDOW_MS = 10_000;
const INPUT_PER_SECOND = 30;
const INPUT_BURST = 2;
const PROOF_PER_SECOND = 2;
const PROOF_BURST = 2;
const CHAT_PER_SECOND = 2;
const CHAT_BURST = 2;
const EDIT_PER_SECOND = 10;
const EDIT_BURST = 4;

interface Bucket {
  readonly tokens: number;
  readonly at: number;
}

interface Limiter {
  readonly browseAt: Option.Option<number>;
  readonly wantTokens: number;
  readonly wantRefillAt: Option.Option<number>;
  readonly frames: Bucket;
  readonly inputs: Bucket;
  readonly proofs: Bucket;
  readonly chats: Bucket;
  readonly edits: Bucket;
  readonly droppedFrames: number;
  readonly droppedAt: Option.Option<number>;
}

export type Admit =
  | { readonly _tag: "ok" }
  | { readonly _tag: "drop" }
  | { readonly _tag: "kick" };

export type Guard =
  | { readonly _tag: "ok" }
  | { readonly _tag: "drop" }
  | { readonly _tag: "limited"; readonly notice: string };

const CHAT_LIMITED_NOTICE = "Two messages a second at most.";
const PROOF_LIMITED_NOTICE = "The door takes two proofs a second.";

const OK: Guard = { _tag: "ok" };
const DROP: Guard = { _tag: "drop" };
const limited = (notice: string): Guard => ({ _tag: "limited", notice });

const filled = (
  bucket: Bucket,
  rate: number,
  burst: number,
  now: number,
): number => Math.min(burst, bucket.tokens + ((now - bucket.at) * rate) / 1000);

const spend = (
  bucket: Bucket,
  rate: number,
  burst: number,
  now: number,
): readonly [boolean, Bucket] => {
  const tokens = filled(bucket, rate, burst, now);
  return tokens >= 1
    ? [true, { tokens: tokens - 1, at: now }]
    : [false, { tokens, at: now }];
};

const expired = (at: Option.Option<number>, now: number, window: number) =>
  Option.match(at, {
    onNone: () => true,
    onSome: (value) => now - value >= window,
  });

export class RateLimits extends Context.Service<
  RateLimits,
  {
    readonly connect: (peer: PeerId) => Effect.Effect<void>;
    readonly disconnect: (peer: PeerId) => Effect.Effect<void>;
    readonly allowBrowse: (peer: PeerId) => Effect.Effect<Guard>;
    readonly allowWant: (peer: PeerId) => Effect.Effect<Guard>;
    readonly allowInput: (peer: PeerId) => Effect.Effect<Guard>;
    readonly allowProof: (peer: PeerId) => Effect.Effect<Guard>;
    readonly allowChat: (peer: PeerId) => Effect.Effect<Guard>;
    readonly allowEdit: (peer: PeerId) => Effect.Effect<Guard>;
    readonly admitFrame: (peer: PeerId) => Effect.Effect<Admit>;
  }
>()("@app/RateLimits") {
  static readonly layer = Layer.effect(
    RateLimits,
    Effect.gen(function* () {
      const limiters = yield* Ref.make(HashMap.empty<PeerId, Limiter>());

      const modify = <A>(
        peer: PeerId,
        transition: (limiter: Limiter) => readonly [A, Limiter],
      ): Effect.Effect<Option.Option<A>> =>
        Ref.modify(limiters, (state) =>
          Option.match(HashMap.get(state, peer), {
            onNone: () => [Option.none<A>(), state] as const,
            onSome: (limiter) => {
              const [value, next] = transition(limiter);
              return [Option.some(value), HashMap.set(state, peer, next)];
            },
          }),
        );

      const connect = Effect.fn("RateLimits.connect")(function* (peer: PeerId) {
        const now = yield* Clock.currentTimeMillis;
        yield* Ref.update(
          limiters,
          HashMap.set(peer, {
            browseAt: Option.none(),
            wantTokens: WANT_BURST,
            wantRefillAt: Option.none(),
            frames: { tokens: FRAME_BURST, at: now },
            inputs: { tokens: INPUT_BURST, at: now },
            proofs: { tokens: PROOF_BURST, at: now },
            chats: { tokens: CHAT_BURST, at: now },
            edits: { tokens: EDIT_BURST, at: now },
            droppedFrames: 0,
            droppedAt: Option.none(),
          }),
        );
      });

      const disconnect = Effect.fn("RateLimits.disconnect")(function* (
        peer: PeerId,
      ) {
        yield* Ref.update(limiters, HashMap.remove(peer));
      });

      const allowBrowse = Effect.fn("RateLimits.allowBrowse")(function* (
        peer: PeerId,
      ) {
        const now = yield* Clock.currentTimeMillis;
        const verdict = yield* modify(
          peer,
          (limiter): readonly [Guard, Limiter] =>
            Option.isSome(limiter.browseAt) &&
            now - limiter.browseAt.value < BROWSE_INTERVAL_MS
              ? [DROP, limiter]
              : [OK, { ...limiter, browseAt: Option.some(now) }],
        );
        return Option.getOrElse(verdict, () => DROP);
      });

      const allowWant = Effect.fn("RateLimits.allowWant")(function* (
        peer: PeerId,
      ) {
        const now = yield* Clock.currentTimeMillis;
        const verdict = yield* modify(
          peer,
          (limiter): readonly [Guard, Limiter] => {
            const refill = expired(
              limiter.wantRefillAt,
              now,
              WANT_REFILL_INTERVAL_MS,
            );
            const wantTokens = refill
              ? Math.min(WANT_BURST, limiter.wantTokens + WANT_REFILL)
              : limiter.wantTokens;
            const wantRefillAt = refill
              ? Option.some(now)
              : limiter.wantRefillAt;

            return wantTokens > 0
              ? [OK, { ...limiter, wantTokens: wantTokens - 1, wantRefillAt }]
              : [DROP, { ...limiter, wantTokens, wantRefillAt }];
          },
        );
        return Option.getOrElse(verdict, () => DROP);
      });

      const allowInput = Effect.fn("RateLimits.allowInput")(function* (
        peer: PeerId,
      ) {
        const now = yield* Clock.currentTimeMillis;
        const spent = yield* modify(
          peer,
          (limiter): readonly [Guard, Limiter] => {
            const [allowed, inputs] = spend(
              limiter.inputs,
              INPUT_PER_SECOND,
              INPUT_BURST,
              now,
            );
            return [allowed ? OK : DROP, { ...limiter, inputs }];
          },
        );
        return Option.getOrElse(spent, () => DROP);
      });

      const allowProof = Effect.fn("RateLimits.allowProof")(function* (
        peer: PeerId,
      ) {
        const now = yield* Clock.currentTimeMillis;
        const spent = yield* modify(
          peer,
          (limiter): readonly [Guard, Limiter] => {
            const [allowed, proofs] = spend(
              limiter.proofs,
              PROOF_PER_SECOND,
              PROOF_BURST,
              now,
            );
            return [
              allowed ? OK : limited(PROOF_LIMITED_NOTICE),
              { ...limiter, proofs },
            ];
          },
        );
        return Option.getOrElse(spent, () => DROP);
      });

      const allowChat = Effect.fn("RateLimits.allowChat")(function* (
        peer: PeerId,
      ) {
        const now = yield* Clock.currentTimeMillis;
        const spent = yield* modify(
          peer,
          (limiter): readonly [Guard, Limiter] => {
            const [allowed, chats] = spend(
              limiter.chats,
              CHAT_PER_SECOND,
              CHAT_BURST,
              now,
            );
            return [
              allowed ? OK : limited(CHAT_LIMITED_NOTICE),
              { ...limiter, chats },
            ];
          },
        );
        return Option.getOrElse(spent, () => DROP);
      });

      const allowEdit = Effect.fn("RateLimits.allowEdit")(function* (
        peer: PeerId,
      ) {
        const now = yield* Clock.currentTimeMillis;
        const spent = yield* modify(
          peer,
          (limiter): readonly [Guard, Limiter] => {
            const [allowed, edits] = spend(
              limiter.edits,
              EDIT_PER_SECOND,
              EDIT_BURST,
              now,
            );
            return [allowed ? OK : DROP, { ...limiter, edits }];
          },
        );
        return Option.getOrElse(spent, () => DROP);
      });

      const admitFrame = Effect.fn("RateLimits.admitFrame")(function* (
        peer: PeerId,
      ) {
        const now = yield* Clock.currentTimeMillis;
        const verdict = yield* modify(
          peer,
          (limiter): readonly [Admit, Limiter] => {
            const [allowed, frames] = spend(
              limiter.frames,
              FRAME_PER_SECOND,
              FRAME_BURST,
              now,
            );
            if (allowed) {
              return [{ _tag: "ok" }, { ...limiter, frames }];
            }

            const reset = expired(
              limiter.droppedAt,
              now,
              FRAME_ABUSE_WINDOW_MS,
            );
            const droppedFrames = (reset ? 0 : limiter.droppedFrames) + 1;
            const droppedAt = reset ? Option.some(now) : limiter.droppedAt;
            return [
              droppedFrames > FRAME_ABUSE_LIMIT
                ? { _tag: "kick" }
                : { _tag: "drop" },
              { ...limiter, frames, droppedFrames, droppedAt },
            ];
          },
        );
        return Option.getOrElse(verdict, (): Admit => ({ _tag: "drop" }));
      });

      return {
        connect,
        disconnect,
        allowBrowse,
        allowWant,
        allowInput,
        allowProof,
        allowChat,
        allowEdit,
        admitFrame,
      };
    }),
  );
}
