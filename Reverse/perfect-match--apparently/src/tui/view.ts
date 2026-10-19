import type { KeyEvent } from "@opentui/core";
import {
  BoxRenderable,
  InputRenderable,
  RGBA,
  ScrollBoxRenderable,
  TextRenderable,
} from "@opentui/core";
import { Data, Effect, Queue } from "effect";
import type { AppState, ScreenModel } from "./screens.ts";
import type { Tone } from "./types.ts";
import { Ambience } from "./story.ts";
import { Terminal } from "./terminal.ts";

const INK = "#cecdc3";
const DEFAULT_AMBIENCE = new Ambience({
  accent: "#3aa99f",
  background: "#100f0f",
  paper: "#1c1b1a",
  border: "#403e3c",
});

const TONES = {
  info: "#878580",
  good: "#879a39",
  warn: "#da702c",
  bad: "#d14d41",
} satisfies Record<Tone, string>;
const color = (hex: string) => RGBA.fromHex(hex);

type ViewEvent = Data.TaggedEnum<{
  Key: { key: KeyEvent };
  Submit: {};
  Quit: {};
}>;
const ViewEvent = Data.taggedEnum<ViewEvent>();

export const createView = Effect.fn("createView")(function* () {
  const renderer = yield* Terminal;
  const events = yield* Queue.unbounded<ViewEvent>();

  const header = new TextRenderable(renderer, {
    id: "header",
    content: " Perfect Match, Apparently    /    Interactive fiction",
    fg: color(DEFAULT_AMBIENCE.accent),
    height: 2,
    flexShrink: 0,
  });

  const location = new TextRenderable(renderer, {
    id: "location",
    fg: color(TONES.info),
    height: 2,
    flexShrink: 0,
  });

  const panel = new BoxRenderable(renderer, {
    id: "panel",
    flexGrow: 1,
    flexDirection: "column",
    border: true,
    borderStyle: "rounded",
    borderColor: color(DEFAULT_AMBIENCE.border),
    backgroundColor: color(DEFAULT_AMBIENCE.paper),
    paddingX: 2,
    minHeight: 0,
  });

  const pages = new ScrollBoxRenderable(renderer, {
    id: "pages",
    flexGrow: 1,
    minHeight: 0,
    scrollX: false,
    scrollY: true,
  });

  const text = new TextRenderable(renderer, {
    id: "body",
    flexShrink: 0,
    fg: color(INK),
    wrapMode: "word",
  });

  const hint = new TextRenderable(renderer, {
    id: "hint",
    content: "",
    fg: color(TONES.info),
    flexShrink: 0,
    wrapMode: "word",
  });

  const input = new InputRenderable(renderer, {
    id: "license",
    flexGrow: 1,
    minWidth: 8,
    value: "dlc1.lic",
    placeholder: "License file path",
    textColor: color(INK),
    placeholderColor: color(TONES.info),
  });

  const prompt = new BoxRenderable(renderer, {
    id: "prompt",
    flexDirection: "row",
    gap: 1,
    flexShrink: 0,
  });

  const licenseLabel = new TextRenderable(renderer, {
    content: "License file",
    fg: color(DEFAULT_AMBIENCE.accent),
  });

  const bar = new TextRenderable(renderer, {
    id: "status",
    content: "",
    fg: color(TONES.info),
    flexShrink: 0,
    wrapMode: "word",
  });

  const root = new BoxRenderable(renderer, {
    id: "root",
    width: "100%",
    height: "100%",
    flexDirection: "column",
    paddingX: 1,
    paddingTop: 1,
    backgroundColor: color(DEFAULT_AMBIENCE.background),
  });

  pages.add(text);
  panel.add(pages);
  prompt.add(licenseLabel);
  prompt.add(input);
  prompt.add(
    new TextRenderable(renderer, {
      content: "Enter to unlock",
      fg: color(TONES.info),
    }),
  );

  for (const child of [header, location, panel, prompt, bar, hint]) {
    root.add(child);
  }

  renderer.root.add(root);

  const onKey = (key: KeyEvent) => {
    Queue.offerUnsafe(events, ViewEvent.Key({ key }));
  };

  const onSubmit = () => {
    Queue.offerUnsafe(events, ViewEvent.Submit());
  };

  const onDestroy = () => {
    Queue.offerUnsafe(events, ViewEvent.Quit());
  };

  yield* Effect.acquireRelease(
    Effect.sync(() => {
      renderer.keyInput.on("keypress", onKey);
      input.on("enter", onSubmit);
      renderer.on("destroy", onDestroy);
    }),
    () =>
      Effect.sync(() => {
        renderer.keyInput.off("keypress", onKey);
        input.off("enter", onSubmit);
        renderer.off("destroy", onDestroy);
        Queue.shutdownUnsafe(events);
        root.destroyRecursively();
      }),
  );

  const render = (model: ScreenModel, state: AppState) =>
    Effect.sync(() => {
      if (renderer.isDestroyed) {
        return;
      }

      const locked = state.screen === "lock";
      const ambience =
        ("story" in state && state.story.ambience) || DEFAULT_AMBIENCE;

      root.backgroundColor = color(ambience.background);
      panel.backgroundColor = color(ambience.paper);
      panel.borderColor = color(ambience.border);
      header.fg = color(ambience.accent);
      location.fg = color(ambience.accent);
      licenseLabel.fg = color(ambience.accent);
      location.content = ` ${model.location}`;
      panel.title = model.panel;
      text.content = model.body;
      hint.content = `${model.hint}\nPgUp/PgDn  Scroll`;
      bar.content = state.status;
      bar.visible = !!state.status;
      bar.fg = color(TONES[state.tone]);
      prompt.visible = locked;
      input.visible = locked;

      if (locked) {
        input.focus();
      } else {
        input.blur();
      }

      renderer.requestRender();
    });

  return {
    events,
    render,
    licensePath: Effect.sync(() => input.value.trim()),
    resetScroll: Effect.sync(() => pages.scrollTo(0)),
    scroll: (amount: number) =>
      Effect.sync(() => {
        pages.scrollBy(amount, "viewport");
        renderer.requestRender();
      }),
  };
});

export type View = Effect.Success<ReturnType<typeof createView>>;
