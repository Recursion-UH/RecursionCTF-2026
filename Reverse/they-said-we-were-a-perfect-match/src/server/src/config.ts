import { Config, Context, Effect, Layer, Schema, type LogLevel } from "effect";

export const Port = Schema.NumberFromString.pipe(
  Schema.check(Schema.isInt()),
  Schema.check(Schema.isBetween({ minimum: 1, maximum: 65535 })),
  Schema.brand("Port"),
);
export type Port = typeof Port.Type;

const defaultPort = Port.make(9101);

const MaxPerIp = Schema.NumberFromString.pipe(
  Schema.check(Schema.isInt()),
  Schema.check(Schema.isBetween({ minimum: 1, maximum: 1024 })),
);
const defaultMaxPerIp = 16;

const logLevels = {
  all: "All",
  fatal: "Fatal",
  error: "Error",
  warn: "Warn",
  info: "Info",
  debug: "Debug",
  trace: "Trace",
  none: "None",
} as const satisfies Record<string, LogLevel.LogLevel>;

const defaultLogLevel = "info";

const defaultFlag = "RECURSION{REDACTED}";
const flagMaxBytes = 128;

const defaultBypassPassword = false;

export class ServerConfig extends Context.Service<
  ServerConfig,
  {
    readonly port: Port;
    readonly maxPerIp: number;
    readonly logLevel: LogLevel.LogLevel;
    readonly flag: string;
    readonly bypassPassword: boolean;
  }
>()("@app/ServerConfig") {
  static readonly layer = Layer.effect(
    ServerConfig,
    Effect.gen(function* () {
      const port = yield* Config.schema(Port, "TSWWAPM_PORT").pipe(
        Config.withDefault(defaultPort),
        Effect.orDie,
      );
      const maxPerIp = yield* Config.schema(
        MaxPerIp,
        "TSWWAPM_MAX_PER_IP",
      ).pipe(Config.withDefault(defaultMaxPerIp), Effect.orDie);
      const logLevel = yield* Config.schema(
        Schema.String,
        "TSWWAPM_LOG_LEVEL",
      ).pipe(
        Config.withDefault(defaultLogLevel),
        Effect.flatMap((name) => {
          const level = logLevels[name.toLowerCase() as keyof typeof logLevels];
          return level === undefined
            ? Effect.die(new Error(`Unknown TSWWAPM_LOG_LEVEL: ${name}`))
            : Effect.succeed(level);
        }),
      );

      const flag = yield* Config.schema(Schema.String, "TSWWAPM_FLAG").pipe(
        Config.withDefault(defaultFlag),
        Effect.orDie,
      );
      const flagBytes = Buffer.byteLength(flag);

      if (flagBytes === 0 || flagBytes > flagMaxBytes) {
        return yield* Effect.die(
          new Error("TSWWAPM_FLAG must be 1..128 bytes"),
        );
      }

      const bypassPassword = yield* Config.schema(
        Schema.Boolean,
        "TSWWAPM_BYPASS_PASSWORD",
      ).pipe(Config.withDefault(defaultBypassPassword), Effect.orDie);

      return { port, maxPerIp, logLevel, flag, bypassPassword };
    }),
  );
}
