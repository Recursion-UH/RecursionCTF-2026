import { Context, Effect, Layer, Match, Queue } from "effect";
import { createController } from "./controller.ts";
import { Game } from "./game.ts";
import { screenModel, storyModel } from "./screens.ts";
import { createView } from "./view.ts";

export class App extends Context.Service<
  App,
  {
    readonly run: Effect.Effect<void>;
  }
>()("pma/tui/App") {
  static readonly layer = Layer.effect(
    App,
    Effect.gen(function* () {
      const game = yield* Game;
      const view = yield* createView();
      const controller = yield* createController(view);

      const render = Effect.fnUntraced(function* () {
        const state = yield* controller.state;
        const model =
          state.screen === "story"
            ? storyModel(yield* game.snapshot.pipe(Effect.orDie))
            : screenModel(state);
        yield* view.render(model, state);
      });

      yield* render();

      const run = Effect.gen(function* () {
        while (true) {
          const event = yield* Queue.take(view.events);
          const keepRunning = yield* Match.value(event).pipe(
            Match.tagsExhaustive({
              Key: ({ key }) => controller.handleKey(key),
              Submit: () => controller.submit().pipe(Effect.as(true)),
              Quit: () => Effect.succeed(false),
            }),
            Effect.catchTags({
              LibraryError: (error) =>
                controller
                  .notify(error.message, error.tone)
                  .pipe(Effect.as(true)),
              GameError: (error) =>
                controller.notify(error.message, "bad").pipe(Effect.as(true)),
            }),
          );

          if (!keepRunning) {
            return;
          }

          yield* render();
        }
      });

      return App.of({ run });
    }),
  );
}
