/**
 * REST surface for the MVP (API-first, no frontend).
 *
 * Everything routes into the Convex functions built elsewhere. The one special
 * case is GET /skill — it returns the student's Hermes-authored skill.md as an
 * actual downloadable markdown file, so you can `curl -O` it or feed it to the
 * Hermes agent as a skill.
 *
 *   POST /baseline/generate      { classId }
 *   POST /assessments/personalized { classId }
 *   GET  /instance?instanceId=...
 *   GET  /instances?studentId=...
 *   POST /submit                 { instanceId, answers:[{questionId,response,confidence?}] }
 *   POST /evaluate               { instanceId }
 *   GET  /profile?studentId=...
 *   GET  /skill?studentId=...     -> text/markdown (skill.md)
 *   GET  /concepts
 */

import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server.js";
import { api } from "./_generated/api.js";
import { internal } from "./_generated/api.js";
import { Webhook } from "svix";

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const http = httpRouter();

http.route({
  path: "/webhooks/dodo",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const secret = process.env.DODO_PAYMENTS_WEBHOOK_SECRET;
    if (!secret) return json({ error: "Dodo webhook secret is not configured" }, 503);

    const rawBody = await req.text();
    let payload: any;
    try {
      payload = new Webhook(secret).verify(rawBody, {
        "webhook-id": req.headers.get("webhook-id") ?? "",
        "webhook-timestamp": req.headers.get("webhook-timestamp") ?? "",
        "webhook-signature": req.headers.get("webhook-signature") ?? "",
      });
    } catch {
      return json({ error: "Invalid webhook signature" }, 401);
    }

    const eventType = payload.type ?? payload.event_type;
    const data = payload.data ?? payload;
    const classId = data.metadata?.classId ?? payload.metadata?.classId;
    if (!eventType || !classId) return json({ received: true, ignored: true });

    await ctx.runMutation(internal.billing.applyWebhook, {
      eventId: req.headers.get("webhook-id") ?? payload.id ?? crypto.randomUUID(),
      eventType,
      classId,
      customerId: data.customer_id ?? data.customer?.customer_id,
      subscriptionId: data.subscription_id,
      productId: data.product_id,
    });
    return json({ received: true });
  }),
});

http.route({
  path: "/baseline/generate",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const { classId } = await req.json();
    if (!classId) return json({ error: "classId required" }, 400);
    return json(await ctx.runAction(api.assessments.generateBaseline, { classId }));
  }),
});

http.route({
  path: "/assessments/personalized",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const { classId } = await req.json();
    if (!classId) return json({ error: "classId required" }, 400);
    return json(await ctx.runAction(api.assessments.generatePersonalized, { classId }));
  }),
});

http.route({
  path: "/instance",
  method: "GET",
  handler: httpAction(async (ctx, req) => {
    const id = new URL(req.url).searchParams.get("instanceId");
    if (!id) return json({ error: "instanceId required" }, 400);
    const inst = await ctx.runQuery(api.assessments.getInstance, { instanceId: id as any });
    return inst ? json(inst) : json({ error: "not found" }, 404);
  }),
});

http.route({
  path: "/instances",
  method: "GET",
  handler: httpAction(async (ctx, req) => {
    const studentId = new URL(req.url).searchParams.get("studentId");
    if (!studentId) return json({ error: "studentId required" }, 400);
    return json(await ctx.runQuery(api.assessments.listInstancesForStudent, { studentId }));
  }),
});

http.route({
  path: "/submit",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const { instanceId, answers } = await req.json();
    if (!instanceId || !Array.isArray(answers))
      return json({ error: "instanceId and answers[] required" }, 400);
    return json(await ctx.runMutation(api.submissions.submit, { instanceId, answers }));
  }),
});

http.route({
  path: "/evaluate",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const { instanceId } = await req.json();
    if (!instanceId) return json({ error: "instanceId required" }, 400);
    return json(await ctx.runAction(api.evaluation.evaluateInstance, { instanceId }));
  }),
});

http.route({
  path: "/profile",
  method: "GET",
  handler: httpAction(async (ctx, req) => {
    const studentId = new URL(req.url).searchParams.get("studentId");
    if (!studentId) return json({ error: "studentId required" }, 400);
    const p = await ctx.runQuery(api.students.getProfile, { studentId });
    return p ? json(p) : json({ error: "not found" }, 404);
  }),
});

// Serve skill.md as an actual markdown file.
http.route({
  path: "/skill",
  method: "GET",
  handler: httpAction(async (ctx, req) => {
    const studentId = new URL(req.url).searchParams.get("studentId");
    if (!studentId) return json({ error: "studentId required" }, 400);
    const s = await ctx.runQuery(api.students.getSkill, { studentId });
    if (!s) return json({ error: "not found" }, 404);
    return new Response(s.skillMarkdown, {
      status: 200,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `inline; filename="${studentId}.skill.md"`,
        "X-Skill-Version": String(s.skillVersion),
      },
    });
  }),
});

http.route({
  path: "/concepts",
  method: "GET",
  handler: httpAction(async (ctx) => {
    return json(await ctx.runQuery(api.curriculum.listConcepts, {}));
  }),
});

export default http;
