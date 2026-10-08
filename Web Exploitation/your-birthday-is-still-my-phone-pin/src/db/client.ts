import { Database } from "bun:sqlite";
import { drizzle, type BunSQLiteDatabase } from "drizzle-orm/bun-sqlite";
import { Context, Effect, Layer, Schema } from "effect";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import * as schema from "./schema";

export const STARTING_BALANCE = 25;
export const DISPUTE_CAP = 400;
export const BOND_PRICE = 500;

export class DatabaseError extends Schema.TaggedError<DatabaseError>()(
  "DatabaseError",
  { cause: Schema.Defect() },
) {}

export class AppDatabase extends Context.Service<
  AppDatabase,
  { readonly db: BunSQLiteDatabase<typeof schema> }
>()("ybismpp/db/AppDatabase") {
  static readonly layer = Layer.effect(
    AppDatabase,
    Effect.gen(function* () {
      const opened = yield* Effect.acquireRelease(
        Effect.sync(bootstrap),
        ({ close }) => Effect.sync(close),
      );
      return AppDatabase.of({ db: opened.db });
    }),
  );
}

export function bootstrap(
  path = process.env.DATABASE_PATH ?? "data/ybismpp.db",
): {
  readonly db: BunSQLiteDatabase<typeof schema>;
  readonly close: () => void;
} {
  if (path !== ":memory:") {
    mkdirSync(dirname(path), { recursive: true });
  }

  const client = new Database(path);
  try {
    client.exec("pragma journal_mode = wal");
    client.exec("pragma foreign_keys = on");
    const db = drizzle(client, { schema });

    const flag = process.env.FLAG ?? "RECURSION{REDACTED}";
    db.insert(schema.vault)
      .values({ label: "arbitration-key", secret: flag })
      .onConflictDoUpdate({ target: schema.vault.label, set: { secret: flag } })
      .run();

    const seeded = [
      {
        sku: "compliance-bond",
        title: "Compliance bond (auditor seat)",
        price: BOND_PRICE,
        grants: "auditor",
      },
      {
        sku: "arbitration-seat",
        title: "Sealed arbitration seat",
        price: null,
        grants: null,
      },
      {
        sku: "statement-export",
        title: "Statement export",
        price: 20,
        grants: null,
      },
    ];

    for (const listing of seeded) {
      db.insert(schema.listings)
        .values(listing)
        .onConflictDoUpdate({
          target: schema.listings.sku,
          set: {
            title: listing.title,
            price: listing.price,
            grants: listing.grants,
          },
        })
        .run();
    }

    return { db, close: () => client.close() };
  } catch (error) {
    client.close();
    throw error;
  }
}
