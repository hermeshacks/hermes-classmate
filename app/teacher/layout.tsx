"use client";

import { TeacherAuthGate } from "@/components/teacher-auth";

export default function TeacherLayout({ children }: { children: React.ReactNode }) {
  return <TeacherAuthGate>{children}</TeacherAuthGate>;
}
