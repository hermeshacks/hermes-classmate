export type QuestionType = "mcq" | "numeric" | "short-answer" | "reasoning";

export type AssessmentQuestion = {
  questionId: string;
  conceptId: string;
  type: QuestionType;
  marks: number;
  prompt: string;
  options: string[] | null;
};

export type AssessmentInstance = {
  instanceId: string;
  studentId: string;
  kind: "baseline" | "personalized";
  status: string;
  totalMarks: number;
  questions: AssessmentQuestion[];
};

export type DraftAnswer = {
  questionId: string;
  response: string;
  confidence?: number;
};
