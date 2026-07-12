/** Teacher <-> student chat (one thread per student). */
import { mutation, query } from "./_generated/server.js";
import { v } from "convex/values";

export const send = mutation({
  args: {
    classId: v.string(),
    studentId: v.string(),
    sender: v.union(v.literal("teacher"), v.literal("student")),
    text: v.string(),
  },
  handler: async (ctx, { classId, studentId, sender, text }) => {
    const trimmed = text.trim();
    if (!trimmed) throw new Error("Empty message");
    await ctx.db.insert("messages", {
      classId, studentId, sender, text: trimmed, createdAt: Date.now(),
      readByTeacher: sender === "teacher",
      readByStudent: sender === "student",
    });
  },
});

export const listForStudent = query({
  args: { studentId: v.string() },
  handler: async (ctx, { studentId }) => {
    return ctx.db
      .query("messages")
      .withIndex("by_student", (q) => q.eq("studentId", studentId))
      .order("asc")
      .collect();
  },
});
