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
import { api, internal } from "./_generated/api.js";
import { auth } from "./auth.js";

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const http = httpRouter();

// Convex Auth sign-in/sign-out/callback routes.
auth.addHttpRoutes(http);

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

// ---- Dodo Payments webhook ------------------------------------------------
// Register this URL in the Dodo dashboard (Developer → Webhooks):
//   https://<your-deployment>.convex.site/webhooks/dodo
// Verifies the Standard-Webhooks HMAC signature before trusting the event.
http.route({
  path: "/webhooks/dodo",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const body = await req.text(); // RAW body — required for signature verification
    const id = req.headers.get("webhook-id") ?? "";
    const ts = req.headers.get("webhook-timestamp") ?? "";
    const sig = req.headers.get("webhook-signature") ?? "";
    const secret = process.env.DODO_WEBHOOK_SECRET;
    if (!secret) return new Response("webhook secret not configured", { status: 500 });

    if (!(await verifyStandardWebhook(secret, id, ts, body, sig)))
      return new Response("invalid signature", { status: 401 });

    let event: any;
    try { event = JSON.parse(body); } catch { return new Response("bad json", { status: 400 }); }

    const type: string = event?.type ?? "";
    const data = event?.data ?? {};
    if (type.startsWith("payment.")) {
      await ctx.runMutation(internal.payments.applyWebhook, {
        sessionId: data.checkout_session_id ?? data.session_id ?? undefined,
        paymentId: data.payment_id ?? undefined,
        status: type === "payment.succeeded" ? "succeeded" : type === "payment.failed" ? "failed" : "pending",
        amount: data.total_amount ?? data.amount ?? undefined,
        currency: data.currency ?? undefined,
        classId: data.metadata?.classId ?? undefined,
      });
    }
    return new Response("ok", { status: 200 });
  }),
});

async function verifyStandardWebhook(secret: string, id: string, ts: string, body: string, sigHeader: string): Promise<boolean> {
  try {
    const raw = secret.startsWith("whsec_") ? secret.slice(6) : secret;
    const keyBytes = base64ToBytes(raw);
    const key = await crypto.subtle.importKey("raw", keyBytes as unknown as BufferSource, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const msg = new TextEncoder().encode(`${id}.${ts}.${body}`) as unknown as BufferSource;
    const mac = await crypto.subtle.sign("HMAC", key, msg);
    const expected = bytesToBase64(new Uint8Array(mac));
    // Header is a space-separated list of "v1,<sig>" entries.
    const provided = sigHeader.split(" ").map((s) => (s.includes(",") ? s.split(",")[1] : s));
    return provided.some((p) => p.length === expected.length && p === expected);
  } catch {
    return false;
  }
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

// ---- ElevenLabs text-to-speech proxy -------------------------------------
// GET /tts?text=...  → audio/mpeg. Keeps the ElevenLabs key server-side; the
// browser just points an <audio> element at this URL. Text is capped to limit
// abuse of the open endpoint, and responses are cacheable (same text → same mp3).
http.route({
  path: "/tts",
  method: "GET",
  handler: httpAction(async (_ctx, req) => {
    const key = process.env.ELEVENLABS_API_KEY;
    if (!key) return new Response("tts not configured", { status: 500 });
    const url = new URL(req.url);
    const text = (url.searchParams.get("text") ?? "").slice(0, 800).trim();
    if (!text) return new Response("text required", { status: 400 });
    const voiceId =
      url.searchParams.get("voice") || process.env.ELEVENLABS_VOICE_ID || "EXAVITQu4vr4xnSDxMaL";

    const el = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({ text, model_id: "eleven_turbo_v2_5" }),
    });
    if (!el.ok) {
      const body = await el.text().catch(() => "");
      return new Response(`tts upstream ${el.status}: ${body.slice(0, 200)}`, { status: 502 });
    }
    const audio = await el.arrayBuffer();
    return new Response(audio, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=86400",
        "Access-Control-Allow-Origin": "*",
      },
    });
  }),
});

export default http;
