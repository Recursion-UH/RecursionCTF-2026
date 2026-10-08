import { eq, sql } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";
import { AppDatabase, DatabaseError } from "../db/client";
import { ledger } from "../db/schema";

export type LedgerExportRow = {
  id: number;
  delta: number;
  kind: string;
  memo: string;
  createdAt: string;
};

export class Audit extends Context.Service<
  Audit,
  {
    readonly exportLedger: (
      accountId: number,
      sortBy: string,
    ) => Effect.Effect<readonly LedgerExportRow[], DatabaseError>;
  }
>()("ybismpp/services/Audit") {
  static readonly layer = Layer.effect(
    Audit,
    Effect.gen(function* () {
      const { db } = yield* AppDatabase;

      const exportLedger = Effect.fn("Audit.exportLedger")(function* (
        accountId: number,
        sortBy: string,
      ) {
        return yield* Effect.try({
          try: () =>
            db
              .select({
                id: ledger.id,
                delta: ledger.delta,
                kind: ledger.kind,
                memo: ledger.memo,
                createdAt: ledger.createdAt,
              })
              .from(ledger)
              .where(eq(ledger.accountId, accountId))
              .orderBy(sql`${sql.identifier(sortBy)}`)
              .all(),
          catch: (cause) => new DatabaseError({ cause }),
        });
      });

      return Audit.of({ exportLedger });
    }),
  );
}
