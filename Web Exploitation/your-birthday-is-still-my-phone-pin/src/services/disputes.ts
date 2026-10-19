import { and, eq, sql, TransactionRollbackError } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";
import { AppDatabase, DatabaseError } from "../db/client";
import { accounts, captures, disputes, ledger } from "../db/schema";

export type Verdict =
  | { status: "approved"; reason: string }
  | { status: "rejected"; reason: string };

export type DisputeInput = {
  accountId: number;
  merchant: string;
  amount: number;
  memo: string;
};

export type Dispute = typeof disputes.$inferSelect;

export type Capture = typeof captures.$inferSelect;

export class Disputes extends Context.Service<
  Disputes,
  {
    readonly reviewDispute: (
      input: DisputeInput,
    ) => Effect.Effect<Verdict, DatabaseError>;
    readonly openDisputeFor: (
      accountId: number,
      merchant: string,
    ) => Effect.Effect<Dispute | undefined, DatabaseError>;
    readonly disputeFor: (
      accountId: number,
      id: number,
    ) => Effect.Effect<Dispute | undefined, DatabaseError>;
    readonly disputesFor: (
      accountId: number,
    ) => Effect.Effect<readonly Dispute[], DatabaseError>;
    readonly capturesFor: (
      accountId: number,
    ) => Effect.Effect<readonly Capture[], DatabaseError>;
    readonly settleDispute: (
      input: DisputeInput,
    ) => Effect.Effect<Dispute, DatabaseError>;
  }
>()("ybismpp/services/Disputes") {
  static readonly layer = Layer.effect(
    Disputes,
    Effect.gen(function* () {
      const { db } = yield* AppDatabase;

      const reviewDispute = Effect.fn("Disputes.reviewDispute")(function* (
        input: DisputeInput,
      ) {
        yield* Effect.sleep("75 millis");
        const capture = yield* Effect.try({
          try: () =>
            db
              .select()
              .from(captures)
              .where(
                and(
                  eq(captures.accountId, input.accountId),
                  eq(captures.merchant, input.merchant),
                ),
              )
              .get(),
          catch: (cause) => new DatabaseError({ cause }),
        });

        if (!capture) {
          return {
            status: "rejected",
            reason: "No matching capture on file",
          } as const;
        }

        if (capture.amount < input.amount) {
          return {
            status: "rejected",
            reason: "Claim exceeds captured amount",
          } as const;
        }

        if (!input.memo.includes(capture.reference)) {
          return {
            status: "rejected",
            reason: "Capture reference not cited",
          } as const;
        }
        return {
          status: "approved",
          reason: `Matched capture ${capture.reference}`,
        } as const;
      });

      const openDisputeFor = Effect.fn("Disputes.openDisputeFor")(function* (
        accountId: number,
        merchant: string,
      ) {
        return yield* Effect.try({
          try: () =>
            db
              .select()
              .from(disputes)
              .where(
                and(
                  eq(disputes.accountId, accountId),
                  eq(disputes.merchant, merchant),
                ),
              )
              .get(),
          catch: (cause) => new DatabaseError({ cause }),
        });
      });

      const disputeFor = Effect.fn("Disputes.disputeFor")(function* (
        accountId: number,
        id: number,
      ) {
        return yield* Effect.try({
          try: () =>
            db
              .select()
              .from(disputes)
              .where(
                and(eq(disputes.id, id), eq(disputes.accountId, accountId)),
              )
              .get(),
          catch: (cause) => new DatabaseError({ cause }),
        });
      });

      const disputesFor = Effect.fn("Disputes.disputesFor")(function* (
        accountId: number,
      ) {
        return yield* Effect.try({
          try: () =>
            db
              .select()
              .from(disputes)
              .where(eq(disputes.accountId, accountId))
              .all(),
          catch: (cause) => new DatabaseError({ cause }),
        });
      });

      const capturesFor = Effect.fn("Disputes.capturesFor")(function* (
        accountId: number,
      ) {
        return yield* Effect.try({
          try: () =>
            db
              .select()
              .from(captures)
              .where(eq(captures.accountId, accountId))
              .all(),
          catch: (cause) => new DatabaseError({ cause }),
        });
      });

      const settleDispute = Effect.fn("Disputes.settleDispute")(function* (
        input: DisputeInput,
      ) {
        return yield* Effect.tryPromise({
          try: async () => {
            const dispute = db
              .insert(disputes)
              .values({
                accountId: input.accountId,
                merchant: input.merchant,
                amount: input.amount,
                memo: input.memo,
                status: "reviewing",
              })
              .returning()
              .get();

            let verdict: Verdict | undefined;
            try {
              await db.transaction(async (tx) => {
                tx.insert(ledger)
                  .values({
                    accountId: input.accountId,
                    delta: input.amount,
                    kind: "provisional_credit",
                    memo: input.merchant,
                  })
                  .run();

                tx.update(accounts)
                  .set({ balance: sql`${accounts.balance} + ${input.amount}` })
                  .where(eq(accounts.id, input.accountId))
                  .run();

                verdict = await Effect.runPromise(reviewDispute(input));
                if (verdict.status === "rejected") {
                  tx.rollback();
                }
              });
            } catch (error) {
              if (!(error instanceof TransactionRollbackError)) {
                throw error;
              }
            }

            db.update(disputes)
              .set({ status: verdict!.status, reason: verdict!.reason })
              .where(eq(disputes.id, dispute.id))
              .run();

            return db
              .select()
              .from(disputes)
              .where(
                and(
                  eq(disputes.id, dispute.id),
                  eq(disputes.accountId, input.accountId),
                ),
              )
              .get()!;
          },
          catch: (cause) => new DatabaseError({ cause }),
        });
      });

      return Disputes.of({
        reviewDispute,
        openDisputeFor,
        disputeFor,
        disputesFor,
        capturesFor,
        settleDispute,
      });
    }),
  );
}
