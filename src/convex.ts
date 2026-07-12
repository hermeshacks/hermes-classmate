import { makeFunctionReference } from "convex/server";

const ref = <TName extends string>(name: TName) => makeFunctionReference(name) as any;

export const convexFunctions = {
  viewer: ref("auth:viewer"),
  completeOnboarding: ref("auth:completeOnboarding"),
  createSchoolCheckoutSession: ref("auth:createSchoolCheckoutSession"),
  classDashboard: ref("dashboard:getClassDashboard"),
  studentWorkspace: ref("dashboard:getStudentWorkspace"),
  listStudents: ref("students:listStudents"),
  getInstance: ref("assessments:getInstance"),
  listInstances: ref("assessments:listInstancesForStudent"),
  getProfile: ref("students:getProfile"),
  getConcepts: ref("curriculum:listConcepts"),
  generateBaseline: ref("assessments:generateBaseline"),
  generatePersonalized: ref("assessments:generatePersonalized"),
  submitAssessment: ref("submissions:submit"),
  evaluateInstance: ref("evaluation:evaluateInstance"),
  seedDemo: ref("seed:run"),
} as const;

export const DEMO_CLASS_ID = "class-7a";
