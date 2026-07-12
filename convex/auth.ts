import { action, mutation, query } from "./_generated/server.js";
import { internal } from "./_generated/api.js";
import { v } from "convex/values";

function slugifySchool(name: string) {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

async function requireIdentity(ctx: { auth: { getUserIdentity: () => Promise<any> } }) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Authentication required.");
  return identity;
}

export const viewer = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;

    const user = await ctx.db
      .query("users")
      .withIndex("by_externalId", (q) => q.eq("externalId", identity.subject))
      .unique();
    const school = user?.schoolId ? await ctx.db.get(user.schoolId) : null;

    return {
      identity: {
        subject: identity.subject,
        email: identity.email ?? null,
        name: identity.name ?? null,
      },
      user,
      school,
    };
  },
});

export const completeOnboarding = mutation({
  args: {
    fullName: v.string(),
    role: v.union(
      v.literal("school_admin"),
      v.literal("teacher"),
      v.literal("student"),
    ),
    schoolName: v.optional(v.string()),
    schoolSlug: v.optional(v.string()),
    linkedStudentId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await requireIdentity(ctx);
    const now = Date.now();

    const existing = await ctx.db
      .query("users")
      .withIndex("by_externalId", (q) => q.eq("externalId", identity.subject))
      .unique();

    let schoolId = existing?.schoolId;

    if (args.role === "school_admin") {
      const schoolName = args.schoolName?.trim();
      if (!schoolName) throw new Error("School name is required for school onboarding.");
      const slug = slugifySchool(schoolName);
      const existingSchool = await ctx.db
        .query("schools")
        .withIndex("by_slug", (q) => q.eq("slug", slug))
        .unique();

      if (existingSchool) {
        schoolId = existingSchool._id;
        await ctx.db.patch(existingSchool._id, {
          name: schoolName,
          onboardingStatus: "billing_pending",
          updatedAt: now,
        });
      } else {
        schoolId = await ctx.db.insert("schools", {
          name: schoolName,
          slug,
          onboardingStatus: "billing_pending",
          subscriptionStatus: "none",
          createdBy: existing?._id,
          createdAt: now,
          updatedAt: now,
        });
      }
    } else if (args.schoolSlug) {
      const school = await ctx.db
        .query("schools")
        .withIndex("by_slug", (q) => q.eq("slug", args.schoolSlug!.trim().toLowerCase()))
        .unique();
      if (!school) throw new Error("School not found. Ask your admin for the correct workspace code.");
      schoolId = school._id;
    }

    const userData = {
      externalId: identity.subject,
      email: identity.email,
      fullName: args.fullName.trim(),
      role: args.role,
      onboardingCompleted: true,
      schoolId,
      linkedStudentId: args.linkedStudentId,
      updatedAt: now,
    };

    let userId = existing?._id;
    if (existing) {
      await ctx.db.patch(existing._id, userData);
    } else {
      userId = await ctx.db.insert("users", {
        ...userData,
        createdAt: now,
      });
    }

    if (args.role === "school_admin" && schoolId) {
      await ctx.db.patch(schoolId, { createdBy: userId!, updatedAt: now });
    }

    return { ok: true, schoolId };
  },
});

export const createSchoolCheckoutSession = action({
  args: {
    schoolId: v.id("schools"),
    customerEmail: v.string(),
    customerName: v.string(),
    productId: v.string(),
    returnUrl: v.string(),
  },
  handler: async (ctx, args) => {
    const identity = await requireIdentity(ctx);
    const authorized = await ctx.runQuery(internal.billing.canManageSchool, {
      externalId: identity.subject,
      schoolId: args.schoolId,
    });
    if (!authorized) throw new Error("You cannot manage billing for this school.");

    const apiKey = process.env.DODO_PAYMENTS_API_KEY;
    if (!apiKey) throw new Error("DODO_PAYMENTS_API_KEY is not configured.");

    const mode = process.env.DODO_PAYMENTS_MODE === "live" ? "live" : "test";
    const baseUrl =
      mode === "live" ? "https://live.dodopayments.com" : "https://test.dodopayments.com";

    const response = await fetch(`${baseUrl}/checkouts`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        product_cart: [{ product_id: args.productId, quantity: 1 }],
        customer: {
          email: args.customerEmail,
          name: args.customerName,
        },
        metadata: {
          schoolId: args.schoolId,
        },
        return_url: args.returnUrl,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Dodo checkout session failed: ${errorText}`);
    }

    const payload = await response.json();
    return {
      checkoutUrl: payload.checkout_url,
      sessionId: payload.session_id,
      mode,
    };
  },
});
