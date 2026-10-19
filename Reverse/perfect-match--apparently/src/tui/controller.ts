import type { KeyEvent } from "@opentui/core";
import { Array, Effect, Match, Option, Ref, Result, Schema } from "effect";
import type { AppState } from "./screens.ts";
import type { Tone } from "./types.ts";
import type { View } from "./view.ts";
import { Game } from "./game.ts";
import { Library } from "./library.ts";
import { Direction } from "./types.ts";

const EMPTY_STORIES = "No .pak story files found. Add them here and press R.";
const libraryScreen = (
  archives: readonly string[],
): Extract<AppState, { screen: "library" }> => ({
  screen: "library",
  archives,
  cursor: 0,
  status: archives.length ? "" : EMPTY_STORIES,
  tone: archives.length ? "info" : "warn",
});

export const createController = Effect.fn("createController")(function* (
  view: Pick<View, "licensePath" | "resetScroll" | "scroll">,
) {
  const game = yield* Game;
  const library = yield* Library;
  const initial = yield* Effect.result(library.list());
  const state = yield* Ref.make<AppState>(
    Result.match(initial, {
      onSuccess: libraryScreen,
      onFailure: (error) => ({
        ...libraryScreen([]),
        status: error.message,
        tone: error.tone,
      }),
    }),
  );
  const notify = (status: string, tone: Tone) =>
    Ref.update(state, (current) => ({ ...current, status, tone }));

  const back = Effect.fn("App.back")(function* () {
    const archives = yield* library.list();
    yield* game.clear;
    yield* view.resetScroll;
    yield* Ref.set(state, libraryScreen(archives));
  });

  const open = Effect.fn("App.open")(function* (name: string) {
    const { bytes, pak } = yield* library.open(name);
    if (pak.sealed) {
      yield* Ref.set(state, {
        screen: "lock",
        name,
        bytes,
        status: "This story needs a license file.",
        tone: "warn",
      });
    } else {
      const story = yield* library.read(pak);
      yield* Ref.set(state, {
        screen: "title",
        name,
        story,
        status: "",
        tone: "good",
      });
    }
    yield* view.resetScroll;
  });

  const submit = Effect.fn("App.submitLicense")(function* () {
    const current = yield* Ref.get(state);
    if (current.screen !== "lock") {
      return;
    }

    const path = yield* view.licensePath;
    const story = yield* library.unlock(current.bytes, path);
    yield* view.resetScroll;
    yield* Ref.set(state, {
      screen: "title",
      name: current.name,
      story,
      status: "Story unlocked. Ready when you are.",
      tone: "good",
    });
  });

  const handleKey = Effect.fn("App.handleKey")(function* (key: KeyEvent) {
    const current = yield* Ref.get(state);
    if (
      (key.ctrl && key.name === "c") ||
      (key.name === "q" && current.screen !== "lock")
    ) {
      return false;
    }

    if (key.name === "pageup" || key.name === "pagedown") {
      yield* view.scroll(key.name === "pageup" ? -1 : 1);
      return true;
    }

    yield* Match.value(current).pipe(
      Match.discriminatorsExhaustive("screen")({
        library: Effect.fnUntraced(function* (current) {
          if (key.name === "up" || key.name === "down") {
            const step = key.name === "up" ? -1 : 1;
            const cursor = Math.max(
              0,
              Math.min(current.cursor + step, current.archives.length - 1),
            );
            yield* Ref.set(state, { ...current, cursor });
          } else if (key.name === "r") {
            const archives = yield* library.list();
            yield* Ref.set(state, {
              ...libraryScreen(archives),
              cursor: Math.min(
                current.cursor,
                Math.max(archives.length - 1, 0),
              ),
              status: archives.length ? "Story list updated." : EMPTY_STORIES,
            });
          } else if (key.name === "return" || key.name === "enter") {
            const selected = Array.get(current.archives, current.cursor);
            if (Option.isSome(selected)) {
              key.preventDefault();
              key.stopPropagation();
              yield* open(selected.value);
            }
          }
        }),
        lock: Effect.fnUntraced(function* () {
          if (key.name === "escape") {
            yield* back();
          }
        }),
        title: Effect.fnUntraced(function* (current) {
          if (key.name === "escape") {
            yield* back();
          } else if (key.name === "return" || key.name === "enter") {
            yield* game.start(current.story);
            yield* Ref.set(state, {
              screen: "story",
              story: current.story,
              status: "",
              tone: "info",
            });
            yield* view.resetScroll;
          }
        }),
        story: Effect.fnUntraced(function* () {
          if (key.name === "escape" || key.name === "m") {
            return yield* back();
          }

          const { view: gameView } = yield* game.snapshot;
          if (gameView.kind === "ending") {
            return;
          }

          if (key.name === "space" || key.name === "return") {
            if (gameView.kind === "board" && !gameView.board.done) {
              yield* game.flip(gameView.board.cursor);
            } else {
              yield* game.advance;
              yield* view.resetScroll;
            }
          } else if (gameView.kind === "board") {
            const direction = Schema.decodeUnknownOption(Direction)(key.name);
            if (Option.isSome(direction)) {
              yield* game.moveCursor(direction.value);
            }
          }
        }),
      }),
    );
    return true;
  });

  return { state: Ref.get(state), notify, handleKey, submit };
});
