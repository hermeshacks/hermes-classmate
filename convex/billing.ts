import { action, internalMutation, query } from "./_generated/server.js";
import { v } from "convex/values";

export const statusForClass = query({
  args: { classId: v.string() },
  handler: async (ctx, { classId }) =>
    await ctx.db
      .query("billingAccounts")
      .withIndex("by_class", (q) => q.eq("classId", classId))
      .unique(),
});

export const createCheckout = action({
  args: {
    classId: v.string(),
    productId: v.string(),
    customerEmail: v.string(),
    returnUrl: v.string(),
  },
  handler: async (_ctx, args) => {
    const apiKey = process.env.DODO_PAYMENTS_API_KEY;
    if (!apiKey) throw new Error("Dodo Payments is not configured.");
    if (!args.productId.trim()) throw new Error("A Dodo product ID is required.");

    const mode = process.env.DODO_PAYMENTS_MODE === "test" ? "test" : "live";
    const response = await fetch(`https://${mode}.dodopayments.com/checkouts`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        product_cart: [{ product_id: args.productId.trim(), quantity: 1 }],
        customer: { email: args.customerEmail.trim() },
        metadata: { classId: args.classId },
        return_url: args.returnUrl,
      }),
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Dodo checkout failed (${response.status}): ${body.slice(0, 240)}`);
    }
    const checkout = (await response.json()) as {
      checkout_url?: string;
      session_id?: string;
    };
    if (!checkout.checkout_url) throw new Error("Dodo returned no checkout URL.");
    return { checkoutUrl: checkout.checkout_url, sessionId: checkout.session_id, mode };
  },
});

export const applyWebhook = internalMutation({
  args: {
    eventId: v.string(),
    eventType: v.string(),
    classId: v.string(),
    customerId: v.optional(v.string()),
    subscriptionId: v.optional(v.string()),
    productId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const duplicate = await ctx.db
      .query("processedWebhookEvents")
      .withIndex("by_provider_event", (q) =>
        q.eq("provider", "dodo").eq("eventId", args.eventId),
      )
      .unique();
    if (duplicate) return { duplicate: true };

    const active = new Set(["subscription.active", "subscription.renewed", "payment.succeeded"]);
    const pastDue = new Set(["subscription.on_hold", "subscription.failed", "payment.failed"]);
    const cancelled = new Set(["subscription.cancelled", "subscription.expired"]);
    const status = active.has(args.eventType)
      ? "active"
      : pastDue.has(args.eventType)
        ? "past_due"
        : cancelled.has(args.eventType)
          ? "cancelled"
          : "pending";

    const existing = await ctx.db
      .query("billingAccounts")
      .withIndex("by_class", (q) => q.eq("classId", args.classId))
      .unique();
    const values = {
      status: status as "pending" | "active" | "past_due" | "cancelled",
      customerId: args.customerId,
      subscriptionId: args.subscriptionId,
      productId: args.productId,
      lastEvent: args.eventType,
      updatedAt: Date.now(),
    };
    if (existing) await ctx.db.patch(existing._id, values);
    else await ctx.db.insert("billingAccounts", { classId: args.classId, ...values });

    await ctx.db.insert("processedWebhookEvents", {
      provider: "dodo",
      eventId: args.eventId,
      eventType: args.eventType,
      processedAt: Date.now(),
    });
    return { duplicate: false };
  },
});
