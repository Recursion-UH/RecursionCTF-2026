import { Context, Effect, Layer, Match } from "effect";
import {
  MSG_FAIL,
  MSG_WORLD,
  MSG_WORLD_META,
  type Text,
} from "../../../gen/packet.ts";
import type { Frame } from "../protocol/frame.ts";
import {
  decodeSpawn,
  encodeFail,
  encodeWorldChunk,
  encodeWorldMeta,
} from "../protocol/messages.ts";
import { ProgramUploader } from "../program/uploader.ts";
import { Inactivity } from "../session/inactivity.ts";
import {
  Sessions,
  type BroadcastError,
  type SendError,
} from "../session/sessions.ts";
import type { PeerId } from "../transport.ts";
import { WorldCatalog } from "../world/catalog.ts";
import { PLAYER_NAME_LENGTH } from "../world/constants.ts";
import { WorldHistory } from "../world/history.ts";
import { WorldMembership, type JoinResult } from "../world/membership.ts";
import { Players } from "../world/players.ts";
import type { WorldData } from "../world/terrain.ts";

const nameOf = (text: Text): string => Buffer.from(text.value).toString();

export class SpawnHandler extends Context.Service<
  SpawnHandler,
  {
    readonly spawn: (
      peer: PeerId,
      frame: Frame,
    ) => Effect.Effect<void, SendError | BroadcastError>;
    readonly unspawn: (
      peer: PeerId,
      frame: Frame,
    ) => Effect.Effect<void, SendError | BroadcastError>;
  }
>()("@app/SpawnHandler") {
  static readonly layer = Layer.effect(
    SpawnHandler,
    Effect.gen(function* () {
      const sessions = yield* Sessions;
      const membership = yield* WorldMembership;
      const catalog = yield* WorldCatalog;
      const players = yield* Players;
      const uploader = yield* ProgramUploader;
      const inactivity = yield* Inactivity;
      const history = yield* WorldHistory;

      const sendWorld = Effect.fn("SpawnHandler.sendWorld")(function* (
        peer: PeerId,
        world: WorldData,
      ) {
        const meta = yield* encodeWorldMeta(world.meta);
        yield* sessions.send(peer, MSG_WORLD_META, meta);

        let index = 0;
        for (const region of world.regions) {
          const columns = Math.ceil(region.meta.width / world.meta.chunkSide);
          const rows = Math.ceil(region.meta.height / world.meta.chunkSide);
          for (let y = 0; y < rows; y++) {
            for (let x = 0; x < columns; x++) {
              const chunk = yield* encodeWorldChunk(
                index,
                x * world.meta.chunkSide,
                y * world.meta.chunkSide,
                region,
                world.meta.chunkSide,
              );
              yield* sessions.send(peer, MSG_WORLD, chunk);
              index += 1;
            }
          }
        }
      });

      const enter = Effect.fn("SpawnHandler.enter")(function* (
        peer: PeerId,
        joined: Extract<JoinResult, { readonly _tag: "joined" }>,
      ) {
        const world = yield* catalog.get(joined.world);
        if (!world) {
          yield* membership.leave(peer);
          return;
        }

        yield* players.join(peer, joined, {
          x: world.meta.spawnX,
          y: world.meta.spawnY,
        });
        yield* inactivity.enterWorld(peer);
        yield* uploader.send(peer, world.challenge);
        yield* sendWorld(peer, world);
        yield* history.replay(peer, joined.world);
        yield* history.say(
          joined.world,
          `${nameOf(joined.name)} entered the world.`,
        );
        yield* Effect.logDebug("Peer spawned").pipe(
          Effect.annotateLogs({ peer, world: joined.world }),
        );
      });

      const spawn = Effect.fn("SpawnHandler.spawn")(function* (
        peer: PeerId,
        frame: Frame,
      ) {
        const message = decodeSpawn(frame.payload);
        if (
          !message ||
          message.name.length < 1 ||
          message.name.length > PLAYER_NAME_LENGTH
        ) {
          return;
        }

        const joined = yield* membership.join(
          message.world,
          peer,
          message.name,
        );

        yield* Match.value(joined).pipe(
          Match.tag("duplicate", () => Effect.void),
          Match.tag("rejected", ({ reason }) =>
            Effect.gen(function* () {
              const payload = yield* encodeFail(reason);
              yield* sessions.send(peer, MSG_FAIL, payload);
            }),
          ),
          Match.tag("joined", (joined) => enter(peer, joined)),
          Match.exhaustive,
        );
      });

      const unspawn = Effect.fn("SpawnHandler.unspawn")(function* (
        peer: PeerId,
        frame: Frame,
      ) {
        if (frame.payload.length !== 0) {
          return;
        }

        const left = yield* membership.leave(peer);
        if (!left) {
          return;
        }

        yield* players.leave(peer);
        yield* inactivity.leaveWorld(peer);
        yield* history.say(left.world, `${nameOf(left.name)} left the world.`);
        yield* Effect.logDebug("Peer unspawned").pipe(
          Effect.annotateLogs({ peer, world: left.world }),
        );
      });

      return { spawn, unspawn };
    }),
  );
}
