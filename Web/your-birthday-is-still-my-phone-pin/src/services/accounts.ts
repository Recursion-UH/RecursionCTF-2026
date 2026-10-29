import { and, desc, eq, gte, sql } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";
import { randomInt } from "node:crypto";
import { AppDatabase, DatabaseError, STARTING_BALANCE } from "../db/client";
import {
  accounts,
  captures,
  ledger,
  listings,
  purchases,
  sessions,
} from "../db/schema";

export type Account = typeof accounts.$inferSelect;

export type Listing = typeof listings.$inferSelect;

export type LedgerEntry = typeof ledger.$inferSelect;

export type PurchaseResult =
  | { ok: true; account: Account; listing: Listing; reference: string }
  | { ok: false; status: 402 | 403 | 404; error: string };

export function accountView(account: Account) {
  return {
    id: account.id,
    handle: account.handle,
    balance: account.balance,
    role: account.role,
  };
}

export class Accounts extends Context.Service<
  Accounts,
  {
    readonly register: (
      handle: string,
    ) => Effect.Effect<{ account: Account; token: string }, DatabaseError>;
    readonly accountForToken: (
      token: string | undefined,
    ) => Effect.Effect<Account | undefined, DatabaseError>;
    readonly accountByHandle: (
      handle: string,
    ) => Effect.Effect<Account | undefined, DatabaseError>;
    readonly ledgerFor: (
      accountId: number,
    ) => Effect.Effect<readonly LedgerEntry[], DatabaseError>;
    readonly purchase: (
      accountId: number,
      sku: string,
    ) => Effect.Effect<PurchaseResult, DatabaseError>;
    readonly listings: () => Effect.Effect<readonly Listing[], DatabaseError>;
  }
>()("ybismpp/services/Accounts") {
  static readonly layer = Layer.effect(
    Accounts,
    Effect.gen(function* () {
      const { db } = yield* AppDatabase;

      const register = Effect.fn("Accounts.register")(function* (
        handle: string,
      ) {
        return yield* Effect.try({
          try: () => {
            const account = db
              .insert(accounts)
              .values({ handle, balance: STARTING_BALANCE })
              .returning()
              .get();

            const token = crypto.randomUUID();
            db.insert(sessions).values({ token, accountId: account.id }).run();
            db.insert(ledger)
              .values({
                accountId: account.id,
                delta: STARTING_BALANCE,
                kind: "opening_bonus",
                memo: "Welcome credit",
              })
              .run();

            return { account, token };
          },
          catch: (cause) => new DatabaseError({ cause }),
        });
      });

      const accountForToken = Effect.fn("Accounts.accountForToken")(function* (
        token: string | undefined,
      ) {
        if (!token) {
          return undefined;
        }

        return yield* Effect.try({
          try: () => {
            const session = db
              .select()
              .from(sessions)
              .where(eq(sessions.token, token))
              .get();
            return session
              ? db
                  .select()
                  .from(accounts)
                  .where(eq(accounts.id, session.accountId))
                  .get()
              : undefined;
          },
          catch: (cause) => new DatabaseError({ cause }),
        });
      });

      const accountByHandle = Effect.fn("Accounts.accountByHandle")(function* (
        handle: string,
      ) {
        return yield* Effect.try({
          try: () =>
            db.select().from(accounts).where(eq(accounts.handle, handle)).get(),
          catch: (cause) => new DatabaseError({ cause }),
        });
      });

      const ledgerFor = Effect.fn("Accounts.ledgerFor")(function* (
        accountId: number,
      ) {
        return yield* Effect.try({
          try: () =>
            db
              .select()
              .from(ledger)
              .where(eq(ledger.accountId, accountId))
              .orderBy(desc(ledger.id))
              .all(),
          catch: (cause) => new DatabaseError({ cause }),
        });
      });

      const purchase = Effect.fn("Accounts.purchase")(function* (
        accountId: number,
        sku: string,
      ) {
        return yield* Effect.try({
          try: (): PurchaseResult => {
            const account = db
              .select()
              .from(accounts)
              .where(eq(accounts.id, accountId))
              .get();

            if (!account) {
              return { ok: false, status: 404, error: "Account not found" };
            }

            const listing = db
              .select()
              .from(listings)
              .where(eq(listings.sku, sku))
              .get();

            if (!listing) {
              return { ok: false, status: 404, error: "Listing not found" };
            }

            if (listing.price === null) {
              return { ok: false, status: 403, error: "Listing is sealed" };
            }

            const price = listing.price;
            const reference: string | null = db.transaction((tx) => {
              const debit = tx
                .update(accounts)
                .set({
                  balance: sql`${accounts.balance} - ${price}`,
                  ...(listing.grants ? { role: listing.grants } : {}),
                })
                .where(
                  and(eq(accounts.id, accountId), gte(accounts.balance, price)),
                )
                .returning({ id: accounts.id })
                .get();

              if (!debit) {
                return null;
              }

              tx.insert(purchases)
                .values({ accountId, listingId: listing.id, price })
                .run();

              tx.insert(ledger)
                .values({
                  accountId,
                  delta: -price,
                  kind: "purchase",
                  memo: listing.sku,
                })
                .run();

              const captureRef = String(randomInt(10000)).padStart(4, "0");
              tx.insert(captures)
                .values({
                  accountId,
                  merchant: listing.sku,
                  amount: price,
                  reference: captureRef,
                })
                .run();

              return captureRef;
            });

            if (reference === null) {
              return { ok: false, status: 402, error: "Insufficient balance" };
            }

            const updated = db
              .select()
              .from(accounts)
              .where(eq(accounts.id, accountId))
              .get()!;
            return { ok: true, account: updated, listing, reference };
          },
          catch: (cause) => new DatabaseError({ cause }),
        });
      });

      const list = Effect.fn("Accounts.listings")(function* () {
        return yield* Effect.try({
          try: () => db.select().from(listings).all(),
          catch: (cause) => new DatabaseError({ cause }),
        });
      });

      return Accounts.of({
        register,
        accountForToken,
        accountByHandle,
        ledgerFor,
        purchase,
        listings: list,
      });
    }),
  );
}
