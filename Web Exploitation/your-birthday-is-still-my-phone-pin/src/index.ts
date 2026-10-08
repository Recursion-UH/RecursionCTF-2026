import { createApp, makeAppRuntime } from "./app";
import { AppDatabase } from "./db/client";

const runtime = makeAppRuntime();
await runtime.runPromise(AppDatabase);

const app = createApp(runtime);

const port = Number(process.env.PORT ?? 3000);
app.listen(port);

const shutdown = async () => {
  app.stop();
  await runtime.dispose();
};

process.once("SIGINT", () => void shutdown());
process.once("SIGTERM", () => void shutdown());

console.log(`🦊 Elysia is running at :${port}`);
