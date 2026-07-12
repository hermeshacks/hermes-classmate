"use client";

/**
 * Lightweight student identity persisted in localStorage — "used for next
 * sessions", exactly as the enroll flow promises. No passwords.
 */
export type StudentSession = {
  studentId: string;
  name: string;
  rollNo: string;
  grade: number;
  classId?: string;
};

const KEY = "cip.student";

export function saveSession(s: StudentSession) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {}
}

export function loadSession(): StudentSession | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as StudentSession) : null;
  } catch {
    return null;
  }
}

export function clearSession() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}
