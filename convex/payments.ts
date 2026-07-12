/**
 * Dodo Payments integration — create a hosted checkout session for the teacher
 * "Pro" upgrade. All secrets stay server-side (Convex env), never in the client.
 *
 * Env:
 *   DODO_API_KEY     — Bearer key (test or live)
 *   DODO_BASE_URL    — https://test.dodopayments.com | https://live.dodopayments.com
 *   DODO_PRODUCT_ID  — the product to sell (create one in the Dodo dashboard)
 */
import { action, mutation, query, internalMutation } from "./_generated/server.js";
import { internal } from "./_generated/api.js";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";

function env(name: string, fallback?: string): string {
  const val = process.env[name] ?? fallback;
  if (val === undefined) throw new Error(`Missing env var ${name}`);
  return val;
}

export const recordCheckout = internalMutation({
  args: { classId: v.string(), sessionId: v.string(), productId: v.string() },
  handler: async (ctx, { classId, sessionId, productId }) => {
    return ctx.db.insert("payments", {
      classId, sessionId, productId, status: "pending",
      createdAt: Date.now(), updatedAt: Date.now(),
    });
  },
});

/** Mark a checkout paid/failed from the webhook (idempotent by sessionId/paymentId). */
export const applyWebhook = internalMutation({
  args: {
    sessionId: v.optional(v.string()),
    paymentId: v.optional(v.string()),
    status: v.string(),
    amount: v.optional(v.number()),
    currency: v.optional(v.string()),
    classId: v.optional(v.string()),
  },
  handler: async (ctx, a) => {
    let row = a.sessionId
      ? await ctx.db.query("payments").withIndex("by_session", (q) => q.eq("sessionId", a.sessionId)).unique()
      : null;
    if (row) {
      await ctx.db.patch(row._id, {
        status: a.status, paymentId: a.paymentId ?? row.paymentId,
        amount: a.amount ?? row.amount, currency: a.currency ?? row.currency,
        updatedAt: Date.now(),
      });
    } else {
      // Webhook arrived without a matching session (e.g. dashboard payment).
      await ctx.db.insert("payments", {
        classId: a.classId ?? "unknown", sessionId: a.sessionId, paymentId: a.paymentId,
        status: a.status, amount: a.amount, currency: a.currency,
        createdAt: Date.now(), updatedAt: Date.now(),
      });
    }
  },
});

/** Whether a class has a successful payment (drives the "Pro" badge). */
export const isPro = query({
  args: { classId: v.string() },
  handler: async (ctx, { classId }) => {
    const rows = await ctx.db.query("payments").withIndex("by_class", (q) => q.eq("classId", classId)).collect();
    return rows.some((r) => r.status === "succeeded");
  },
});

/** Create a Dodo checkout session and return its hosted URL. */
export const createCheckout = action({
  args: { classId: v.string(), returnUrl: v.optional(v.string()) },
  handler: async (ctx, { classId, returnUrl }): Promise<{ checkoutUrl: string; sessionId: string }> => {
    if (!(await getAuthUserId(ctx))) throw new Error("Not authenticated");
    const productId = env("DODO_PRODUCT_ID");
    const res = await fetch(`${env("DODO_BASE_URL", "https://live.dodopayments.com")}/checkouts`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${env("DODO_API_KEY")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        product_cart: [{ product_id: productId, quantity: 1 }],
        return_url: returnUrl,
        metadata: { classId },
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Dodo checkout failed (${res.status}): ${body.slice(0, 300)}`);
    }
    const json = (await res.json()) as { checkout_url?: string; session_id?: string };
    const checkoutUrl = json.checkout_url;
    const sessionId = json.session_id ?? "";
    if (!checkoutUrl) throw new Error("Dodo did not return a checkout_url");
    if (sessionId) {
      await ctx.runMutation(internal.payments.recordCheckout, { classId, sessionId, productId });
    }
    return { checkoutUrl, sessionId };
  },
});
