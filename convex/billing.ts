import { internalMutation, internalQuery } from "./_generated/server.js";
import { v } from "convex/values";

export const canManageSchool = internalQuery({
  args: { externalId: v.string(), schoolId: v.id("schools") },
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_externalId", (q) => q.eq("externalId", args.externalId))
      .unique();
    return Boolean(
      user && user.role === "school_admin" && user.schoolId === args.schoolId,
    );
  },
});

export const applyDodoEvent = internalMutation({
  args: {
    eventId: v.string(),
    eventType: v.string(),
    schoolId: v.string(),
    customerId: v.optional(v.string()),
    subscriptionId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const duplicate = await ctx.db
      .query("processedWebhookEvents")
      .withIndex("by_provider_event", (q) =>
        q.eq("provider", "dodo").eq("eventId", args.eventId),
      )
      .unique();
    if (duplicate) return { duplicate: true };

    const school = await ctx.db.get(args.schoolId as any);
    if (!school) throw new Error("Webhook references an unknown school.");

    const activeEvents = new Set([
      "subscription.active",
      "subscription.renewed",
      "payment.succeeded",
    ]);
    const pastDueEvents = new Set([
      "subscription.on_hold",
      "subscription.failed",
      "payment.failed",
    ]);
    const inactiveEvents = new Set([
      "subscription.cancelled",
      "subscription.expired",
    ]);

    if (activeEvents.has(args.eventType)) {
      await ctx.db.patch(school._id, {
        onboardingStatus: "active",
        subscriptionStatus: "active",
        dodoCustomerId: args.customerId,
        dodoSubscriptionId: args.subscriptionId,
        planLabel: "School Launch",
        updatedAt: Date.now(),
      });
    } else if (pastDueEvents.has(args.eventType)) {
      await ctx.db.patch(school._id, {
        subscriptionStatus: "past_due",
        updatedAt: Date.now(),
      });
    } else if (inactiveEvents.has(args.eventType)) {
      await ctx.db.patch(school._id, {
        onboardingStatus: "billing_pending",
        subscriptionStatus: "none",
        updatedAt: Date.now(),
      });
    }

    await ctx.db.insert("processedWebhookEvents", {
      provider: "dodo",
      eventId: args.eventId,
      eventType: args.eventType,
      processedAt: Date.now(),
    });
    return { duplicate: false };
  },
});
