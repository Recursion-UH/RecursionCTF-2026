import { Layer, ManagedRuntime } from "effect";
import { Elysia, t } from "elysia";
import { AppDatabase, DISPUTE_CAP } from "./db/client";
import { Accounts, accountView } from "./services/accounts";
import { Audit } from "./services/audit";
import { Disputes } from "./services/disputes";

const SESSION_COOKIE = "sid";

const AppDatabaseLayer = AppDatabase.layer;

export const AppLayer = Layer.mergeAll(
  Accounts.layer,
  Disputes.layer,
  Audit.layer,
).pipe(Layer.provideMerge(AppDatabaseLayer));

export const makeAppRuntime = () => ManagedRuntime.make(AppLayer);

export type AppRuntime = ReturnType<typeof makeAppRuntime>;

const sessionToken = (cookie: Record<string, { value?: unknown }>) => {
  const value = cookie[SESSION_COOKIE]?.value;
  return typeof value === "string" ? value : undefined;
};

export const createApp = (runtime: AppRuntime) =>
  new Elysia()
    .get("/", () => ({
      service: "ybismpp",
      endpoints: [
        "POST /api/register",
        "GET /api/me",
        "GET /api/listings",
        "POST /api/listings/:sku/buy",
        "POST /api/disputes",
        "GET /api/audit/export",
      ],
    }))
    .get("/healthz", () => ({ ok: true }))
    .post(
      "/api/register",
      async ({ body, cookie, status }) => {
        const handle = body.handle.trim().toLowerCase();
        if (!/^[a-z0-9_-]{3,24}$/.test(handle)) {
          return status(400, { error: "Invalid handle" });
        }

        const accounts = await runtime.runPromise(Accounts);
        if (await runtime.runPromise(accounts.accountByHandle(handle))) {
          return status(409, { error: "Handle already taken" });
        }

        const { account, token } = await runtime.runPromise(
          accounts.register(handle),
        );

        const session = cookie[SESSION_COOKIE]!;
        session.value = token;
        session.httpOnly = true;
        session.sameSite = "lax";
        session.path = "/";
        session.maxAge = 60 * 60 * 24 * 7;

        return { account: accountView(account) };
      },
      { body: t.Object({ handle: t.String({ minLength: 3, maxLength: 24 }) }) },
    )
    .get("/api/me", async ({ cookie, status }) => {
      const [accounts, disputes] = await Promise.all([
        runtime.runPromise(Accounts),
        runtime.runPromise(Disputes),
      ]);
      const account = await runtime.runPromise(
        accounts.accountForToken(sessionToken(cookie as never)),
      );

      if (!account) {
        return status(401, { error: "Unauthenticated" });
      }

      const [ledger, accountDisputes, accountCaptures] = await Promise.all([
        runtime.runPromise(accounts.ledgerFor(account.id)),
        runtime.runPromise(disputes.disputesFor(account.id)),
        runtime.runPromise(disputes.capturesFor(account.id)),
      ]);

      return {
        account: accountView(account),
        ledger,
        disputes: accountDisputes,
        captures: accountCaptures,
      };
    })
    .get("/api/listings", async () => {
      const accounts = await runtime.runPromise(Accounts);
      const rows = await runtime.runPromise(accounts.listings());
      return {
        listings: rows.map((listing) => ({
          sku: listing.sku,
          title: listing.title,
          price: listing.price,
          grants: listing.grants,
        })),
      };
    })
    .post(
      "/api/listings/:sku/buy",
      async ({ params, cookie, status }) => {
        const accounts = await runtime.runPromise(Accounts);
        const account = await runtime.runPromise(
          accounts.accountForToken(sessionToken(cookie as never)),
        );

        if (!account) {
          return status(401, { error: "Unauthenticated" });
        }

        const result = await runtime.runPromise(
          accounts.purchase(account.id, params.sku),
        );
        if (!result.ok) {
          return status(result.status, { error: result.error });
        }

        return {
          account: accountView(result.account),
          listing: result.listing.sku,
          reference: result.reference,
        };
      },
      { params: t.Object({ sku: t.String({ maxLength: 64 }) }) },
    )
    .post(
      "/api/disputes",
      async ({ body, cookie, status }) => {
        const [accounts, disputes] = await Promise.all([
          runtime.runPromise(Accounts),
          runtime.runPromise(Disputes),
        ]);
        const account = await runtime.runPromise(
          accounts.accountForToken(sessionToken(cookie as never)),
        );

        if (!account) {
          return status(401, { error: "Unauthenticated" });
        }

        const merchant = body.merchant.trim().toLowerCase();
        if (
          await runtime.runPromise(
            disputes.openDisputeFor(account.id, merchant),
          )
        ) {
          return status(409, {
            error: "A dispute has already been filed for this merchant",
          });
        }

        const dispute = await runtime.runPromise(
          disputes.settleDispute({
            accountId: account.id,
            merchant,
            amount: body.amount,
            memo: body.memo ?? "",
          }),
        );

        const updated = (await runtime.runPromise(
          accounts.accountForToken(sessionToken(cookie as never)),
        ))!;
        return { dispute, account: accountView(updated) };
      },
      {
        body: t.Object({
          merchant: t.String({ minLength: 2, maxLength: 64 }),
          amount: t.Integer({ minimum: 1, maximum: DISPUTE_CAP }),
          memo: t.Optional(t.String({ maxLength: 256 })),
        }),
      },
    )
    .get("/api/audit/export", async ({ cookie, query, status }) => {
      const [accounts, audit] = await Promise.all([
        runtime.runPromise(Accounts),
        runtime.runPromise(Audit),
      ]);
      const account = await runtime.runPromise(
        accounts.accountForToken(sessionToken(cookie as never)),
      );
      if (!account) {
        return status(401, { error: "Unauthenticated" });
      }

      if (account.role !== "auditor") {
        return status(403, { error: "Auditor seat required" });
      }

      const sortBy =
        typeof query.sort === "string" && query.sort.length > 0
          ? query.sort
          : "created_at";

      try {
        const rows = await runtime.runPromise(
          audit.exportLedger(account.id, sortBy),
        );
        return { rows };
      } catch (error) {
        console.error("Audit export failed", error);
        return status(500, { error: "Audit export failed" });
      }
    });
