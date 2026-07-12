import { FormEvent, useMemo, useState } from "react";
import {
  ClerkLoaded,
  ClerkLoading,
  Show,
  SignInButton,
  UserButton,
  useUser,
} from "@clerk/react";
import { useAction, useConvexAuth, useMutation, useQuery } from "convex/react";
import { AssessmentPlayer } from "./components/AssessmentPlayer";
import { DEMO_CLASS_ID, convexFunctions } from "./convex";
import type { DraftAnswer } from "./types";

type AppProps = {
  authConfigured: boolean;
};

type Role = "school_admin" | "teacher" | "student";

type Viewer = {
  identity: {
    subject: string;
    email: string | null;
    name: string | null;
  };
  user: {
    fullName: string;
    role: Role;
    onboardingCompleted: boolean;
    linkedStudentId?: string;
    schoolId?: string;
  } | null;
  school: {
    _id: string;
    name: string;
    slug: string;
    onboardingStatus: string;
    subscriptionStatus: string;
    planLabel?: string;
  } | null;
};

type StudentSummary = {
  _id: string;
  studentId: string;
  classId: string;
  name: string;
  profile: {
    conceptMastery: Record<string, number>;
    recommendedDifficulty: string;
    misconceptions: { code: string; occurrences: number }[];
    trend?: string;
    isBaseline: boolean;
  } | null;
  latestInstance: {
    _id: string;
    status: string;
    kind: string;
    createdAt: number;
  } | null;
  latestEvaluation: {
    totalMarksEarned: number;
    totalMarksAvailable: number;
  } | null;
};

type DashboardData = {
  classId: string;
  concepts: {
    conceptId: string;
    name: string;
    learningObjective: string;
    teachingOrder: number;
  }[];
  teachingProgress: {
    conceptId: string;
    status: string;
    updatedAt: number;
  }[];
  students: StudentSummary[];
  recentInstances: {
    _id: string;
    studentId: string;
    status: string;
    kind: string;
    evaluation: {
      totalMarksEarned: number;
      totalMarksAvailable: number;
    } | null;
  }[];
};

type WorkspaceData = {
  student: StudentSummary;
  profile: StudentSummary["profile"];
  instances: {
    _id: string;
    status: string;
    kind: string;
    createdAt: number;
    evaluation: {
      totalMarksEarned: number;
      totalMarksAvailable: number;
    } | null;
  }[];
};

type InstanceData = {
  instanceId: string;
  studentId: string;
  kind: "baseline" | "personalized";
  status: string;
  totalMarks: number;
  questions: {
    questionId: string;
    conceptId: string;
    type: "mcq" | "numeric" | "short-answer" | "reasoning";
    marks: number;
    prompt: string;
    options: string[] | null;
  }[];
};

type OnboardingForm = {
  fullName: string;
  role: Role;
  schoolName: string;
  schoolSlug: string;
  linkedStudentId: string;
};

function formatPercent(value: number) {
  return `${Math.round(value)}%`;
}

function formatDate(timestamp: number) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(timestamp);
}

function EmptyAuthState() {
  return (
    <div className="setup-state">
      <div className="setup-card">
        <p className="eyebrow">Authentication Setup</p>
        <h1>Clerk is not configured yet.</h1>
        <p>
          Add `VITE_CLERK_PUBLISHABLE_KEY` and `CLERK_JWT_ISSUER_DOMAIN` to connect
          school, teacher, and student logins to Convex.
        </p>
      </div>
    </div>
  );
}

function SignedOutLanding() {
  const roleCards: { role: Role; title: string; body: string }[] = [
    {
      role: "school_admin",
      title: "School admin access",
      body: "Onboard the school, activate billing, and manage the workspace.",
    },
    {
      role: "teacher",
      title: "Teacher workspace",
      body: "Generate quizzes, review mastery, and keep the teaching plan focused.",
    },
    {
      role: "student",
      title: "Student assessment room",
      body: "Take assigned assessments in a distraction-free flow.",
    },
  ];

  return (
    <div className="marketing-shell">
      <header className="marketing-topbar">
        <div>
          <p className="eyebrow">Hermes Classmate</p>
          <strong className="wordmark">Assessment intelligence for schools</strong>
        </div>
        <SignInButton mode="modal">
          <button className="primary-button" type="button">
            Log in
          </button>
        </SignInButton>
      </header>

      <section className="marketing-hero">
        <div className="hero-copy-column">
          <p className="eyebrow">Minimal. Clear. Operational.</p>
          <h1>One assessment workspace for schools, teachers, and students.</h1>
          <p className="hero-copy">
            The UI keeps the signal high: onboarding, adaptive assessments, mastery
            tracking, and weekly teaching decisions without the noisy dashboard sprawl.
          </p>
          <div className="hero-actions">
            <SignInButton mode="modal">
              <button className="primary-button" type="button">
                Get started
              </button>
            </SignInButton>
            <button className="secondary-button" type="button">
              View product flow
            </button>
          </div>
        </div>

        <div className="hero-board">
          <div className="hero-metric">
            <span>School onboarding</span>
            <strong>Clerk + Dodo</strong>
          </div>
          <div className="hero-metric">
            <span>Teacher workflow</span>
            <strong>Quiz to mastery</strong>
          </div>
          <div className="hero-metric">
            <span>Student flow</span>
            <strong>Quiet assessment room</strong>
          </div>
        </div>
      </section>

      <section className="role-grid">
        {roleCards.map((card) => (
          <article className="role-card" key={card.role}>
            <p className="eyebrow">{card.role.replace("_", " ")}</p>
            <h2>{card.title}</h2>
            <p>{card.body}</p>
            <SignInButton mode="modal">
              <button className="secondary-button" type="button">
                Continue
              </button>
            </SignInButton>
          </article>
        ))}
      </section>
    </div>
  );
}

function OnboardingFlow() {
  const { user } = useUser();
  const completeOnboarding = useMutation(convexFunctions.completeOnboarding);
  const createCheckoutSession = useAction(convexFunctions.createSchoolCheckoutSession);
  const viewer = useQuery(convexFunctions.viewer, {}) as Viewer | null | undefined;
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [form, setForm] = useState<OnboardingForm>({
    fullName: user?.fullName ?? user?.firstName ?? "",
    role: "school_admin",
    schoolName: "",
    schoolSlug: "",
    linkedStudentId: "",
  });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setDone(null);

    try {
      const result = (await completeOnboarding({
        fullName: form.fullName,
        role: form.role,
        schoolName: form.role === "school_admin" ? form.schoolName : undefined,
        schoolSlug: form.role !== "school_admin" ? form.schoolSlug : undefined,
        linkedStudentId: form.role === "student" ? form.linkedStudentId : undefined,
      })) as { schoolId?: string };

      if (
        form.role === "school_admin" &&
        result.schoolId &&
        import.meta.env.VITE_DODO_SCHOOL_PRODUCT_ID &&
        user?.primaryEmailAddress?.emailAddress
      ) {
        const session = (await createCheckoutSession({
          schoolId: result.schoolId as never,
          customerEmail: user.primaryEmailAddress.emailAddress,
          customerName: form.fullName,
          productId: import.meta.env.VITE_DODO_SCHOOL_PRODUCT_ID,
          returnUrl: window.location.href,
        })) as { checkoutUrl?: string };

        if (session.checkoutUrl) {
          window.location.href = session.checkoutUrl;
          return;
        }

      }

      setDone("Onboarding saved. Your workspace is ready.");
    } catch (onboardingError) {
      setError(
        onboardingError instanceof Error
          ? onboardingError.message
          : "Unable to complete onboarding.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="setup-state">
      <form className="setup-card onboarding-card" onSubmit={submit}>
        <p className="eyebrow">Workspace Setup</p>
        <h1>Finish your access profile</h1>
        <p>
          We keep school admin, teacher, and student experiences separate so each
          dashboard stays focused.
        </p>

        <label className="field">
          <span className="field-label">Full name</span>
          <input
            className="text-input"
            onChange={(event) => setForm((current) => ({ ...current, fullName: event.target.value }))}
            required
            value={form.fullName}
          />
        </label>

        <div className="role-switcher">
          {(["school_admin", "teacher", "student"] as Role[]).map((role) => (
            <button
              className={`role-switch ${form.role === role ? "role-switch-active" : ""}`}
              key={role}
              onClick={() => setForm((current) => ({ ...current, role }))}
              type="button"
            >
              {role.replace("_", " ")}
            </button>
          ))}
        </div>

        {form.role === "school_admin" ? (
          <label className="field">
            <span className="field-label">School name</span>
            <input
              className="text-input"
              onChange={(event) =>
                setForm((current) => ({ ...current, schoolName: event.target.value }))
              }
              placeholder="Example: Greenwood Public School"
              required
              value={form.schoolName}
            />
          </label>
        ) : (
          <label className="field">
            <span className="field-label">School workspace code</span>
            <input
              className="text-input"
              onChange={(event) =>
                setForm((current) => ({ ...current, schoolSlug: event.target.value }))
              }
              placeholder="greenwood-public-school"
              required
              value={form.schoolSlug}
            />
          </label>
        )}

        {form.role === "student" ? (
          <label className="field">
            <span className="field-label">Linked student ID</span>
            <input
              className="text-input"
              onChange={(event) =>
                setForm((current) => ({ ...current, linkedStudentId: event.target.value }))
              }
              placeholder="student-A"
              required
              value={form.linkedStudentId}
            />
          </label>
        ) : null}

        {viewer?.school ? (
          <div className="info-chip-row">
            <span className="pill">{viewer.school.name}</span>
            <span className="pill">Billing: {viewer.school.subscriptionStatus}</span>
          </div>
        ) : null}

        {error ? <p className="error-text">{error}</p> : null}
        {done ? <p className="flash-banner">{done}</p> : null}

        <button className="primary-button" disabled={submitting} type="submit">
          {submitting
            ? "Saving..."
            : form.role === "school_admin"
              ? "Continue to school billing"
              : "Finish setup"}
        </button>
      </form>
    </div>
  );
}

function TeacherDashboard() {
  const [selectedStudentId, setSelectedStudentId] = useState<string>("student-A");
  const [selectedInstanceId, setSelectedInstanceId] = useState<string | null>(null);
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  const dashboard = useQuery(convexFunctions.classDashboard, {
    classId: DEMO_CLASS_ID,
  }) as DashboardData | undefined;
  const workspace = useQuery(
    convexFunctions.studentWorkspace,
    selectedStudentId ? { studentId: selectedStudentId } : "skip",
  ) as WorkspaceData | null | undefined;
  const activeInstanceId = selectedInstanceId ?? workspace?.instances?.[0]?._id ?? null;
  const activeInstance = useQuery(
    convexFunctions.getInstance,
    activeInstanceId ? { instanceId: activeInstanceId as never } : "skip",
  ) as InstanceData | null | undefined;

  const seedDemo = useMutation(convexFunctions.seedDemo);
  const submitAssessment = useMutation(convexFunctions.submitAssessment);
  const generateBaseline = useAction(convexFunctions.generateBaseline);
  const generatePersonalized = useAction(convexFunctions.generatePersonalized);
  const evaluateInstance = useAction(convexFunctions.evaluateInstance);

  const selectedStudent = dashboard?.students.find((student) => student.studentId === selectedStudentId);
  const progressMap = new Map(
    dashboard?.teachingProgress.map((item) => [item.conceptId, item.status]) ?? [],
  );

  async function runTask(label: string, task: () => Promise<unknown>, successMessage: string) {
    setBusyLabel(label);
    setFlash(null);
    try {
      await task();
      setFlash(successMessage);
    } finally {
      setBusyLabel(null);
    }
  }

  async function handleSubmit(answers: DraftAnswer[]) {
    if (!activeInstanceId) return;
    await runTask(
      "Saving answers",
      () => submitAssessment({ instanceId: activeInstanceId as never, answers: answers as never }),
      "Answers submitted. This attempt is ready for evaluation.",
    );
  }

  async function handleEvaluate() {
    if (!activeInstanceId) return;
    await runTask(
      "Evaluating",
      () => evaluateInstance({ instanceId: activeInstanceId as never }),
      "Evaluation complete. Mastery and skill cards are refreshed.",
    );
  }

  return (
    <div className="workspace-shell">
      <aside className="workspace-sidebar">
        <div className="sidebar-topline">
          <div>
            <p className="eyebrow">Teacher Workspace</p>
            <h1>Assessment operations</h1>
          </div>
          <UserButton />
        </div>

        <div className="panel compact-panel">
          <p className="eyebrow">Actions</p>
          <div className="button-stack">
            <button
              className="secondary-button"
              disabled={busyLabel !== null}
              onClick={() =>
                runTask("Seeding demo data", () => seedDemo({}), "Demo class seeded.")
              }
              type="button"
            >
              Seed class
            </button>
            <button
              className="primary-button"
              disabled={busyLabel !== null}
              onClick={() =>
                runTask(
                  "Generating baseline",
                  () => generateBaseline({ classId: DEMO_CLASS_ID }),
                  "Baseline assessments generated.",
                )
              }
              type="button"
            >
              Generate baseline
            </button>
            <button
              className="secondary-button"
              disabled={busyLabel !== null}
              onClick={() =>
                runTask(
                  "Generating personalized",
                  () => generatePersonalized({ classId: DEMO_CLASS_ID }),
                  "Personalized assessments generated.",
                )
              }
              type="button"
            >
              Generate personalized
            </button>
          </div>
          <p className="micro-copy">{busyLabel ? `${busyLabel}...` : "Quiet, task-first controls."}</p>
        </div>

        <div className="panel compact-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Roster</p>
              <h2>Students</h2>
            </div>
            <span className="pill">{dashboard?.students.length ?? 0}</span>
          </div>
          <div className="student-list">
            {(dashboard?.students ?? []).map((student) => (
              <button
                className={`student-card ${selectedStudentId === student.studentId ? "student-card-active" : ""}`}
                key={student.studentId}
                onClick={() => {
                  setSelectedStudentId(student.studentId);
                  setSelectedInstanceId(student.latestInstance?._id ?? null);
                }}
                type="button"
              >
                <div>
                  <strong>{student.name}</strong>
                  <p>{student.studentId}</p>
                </div>
                <span className="micro-copy">
                  {student.latestEvaluation
                    ? `${student.latestEvaluation.totalMarksEarned}/${student.latestEvaluation.totalMarksAvailable}`
                    : "No grade"}
                </span>
              </button>
            ))}
          </div>
        </div>
      </aside>

      <main className="workspace-main">
        <section className="workspace-header panel">
          <div>
            <p className="eyebrow">Class overview</p>
            <h2>{DEMO_CLASS_ID}</h2>
          </div>
          <div className="summary-strip">
            <div>
              <span>Concepts</span>
              <strong>{dashboard?.concepts.length ?? 0}</strong>
            </div>
            <div>
              <span>Recent runs</span>
              <strong>{dashboard?.recentInstances.length ?? 0}</strong>
            </div>
            <div>
              <span>Selected student</span>
              <strong>{selectedStudent?.name ?? "None"}</strong>
            </div>
          </div>
        </section>

        {flash ? <section className="flash-banner">{flash}</section> : null}

        <section className="pro-grid">
          <section className="panel">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Teaching progress</p>
                <h2>Concept coverage</h2>
              </div>
            </div>
            <div className="clean-list">
              {(dashboard?.concepts ?? []).map((concept) => (
                <div className="clean-row" key={concept.conceptId}>
                  <div>
                    <strong>{concept.name}</strong>
                    <p>{concept.learningObjective}</p>
                  </div>
                  <span className="pill">{progressMap.get(concept.conceptId) ?? "unplanned"}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="panel">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Selected profile</p>
                <h2>{selectedStudent?.name ?? "No student selected"}</h2>
              </div>
            </div>
            {selectedStudent?.profile ? (
              <div className="mastery-list">
                {Object.entries(selectedStudent.profile.conceptMastery).map(([conceptId, value]) => (
                  <div className="mastery-row" key={conceptId}>
                    <span>{conceptId}</span>
                    <div className="mastery-bar">
                      <div className="mastery-fill" style={{ width: `${value}%` }}></div>
                    </div>
                    <strong>{formatPercent(value)}</strong>
                  </div>
                ))}
              </div>
            ) : (
              <p className="empty-state">This student has not completed a scored assessment yet.</p>
            )}
          </section>
        </section>

        <section className="pro-grid">
          <section className="panel">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Attempts</p>
                <h2>Student assessment history</h2>
              </div>
            </div>
            <div className="instance-list">
              {(workspace?.instances ?? []).map((instance) => (
                <button
                  className={`instance-card ${activeInstanceId === instance._id ? "instance-card-active" : ""}`}
                  key={instance._id}
                  onClick={() => setSelectedInstanceId(instance._id)}
                  type="button"
                >
                  <div>
                    <strong>{instance.kind}</strong>
                    <p>{formatDate(instance.createdAt)}</p>
                  </div>
                  <div className="student-card-side">
                    <span className="pill">{instance.status}</span>
                    <span className="micro-copy">
                      {instance.evaluation
                        ? `${instance.evaluation.totalMarksEarned}/${instance.evaluation.totalMarksAvailable}`
                        : "Not graded"}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </section>

          {activeInstance ? (
            <AssessmentPlayer
              evaluating={busyLabel === "Evaluating"}
              instance={activeInstance}
              onEvaluate={handleEvaluate}
              onSubmit={handleSubmit}
              submitting={busyLabel === "Saving answers"}
            />
          ) : (
            <section className="panel">
              <p className="empty-state">No assessment is selected right now.</p>
            </section>
          )}
        </section>
      </main>
    </div>
  );
}

function SchoolAdminDashboard({ viewer }: { viewer: Viewer }) {
  return (
    <div className="workspace-shell">
      <aside className="workspace-sidebar">
        <div className="sidebar-topline">
          <div>
            <p className="eyebrow">School Admin</p>
            <h1>{viewer.school?.name ?? "School setup"}</h1>
          </div>
          <UserButton />
        </div>

        <div className="panel compact-panel">
          <p className="eyebrow">Billing</p>
          <h2>{viewer.school?.planLabel ?? "School Launch"}</h2>
          <p className="micro-copy">
            Dodo Payments is reserved for school onboarding so teacher and student
            dashboards stay operationally clean.
          </p>
          <div className="info-chip-row">
            <span className="pill">Status: {viewer.school?.subscriptionStatus ?? "pending"}</span>
            <span className="pill">Workspace: {viewer.school?.slug ?? "draft"}</span>
          </div>
        </div>
      </aside>

      <main className="workspace-main">
        <section className="workspace-header panel">
          <div>
            <p className="eyebrow">Admin overview</p>
            <h2>Onboarding control tower</h2>
          </div>
          <div className="summary-strip">
            <div>
              <span>School</span>
              <strong>{viewer.school?.name ?? "Draft"}</strong>
            </div>
            <div>
              <span>Billing</span>
              <strong>{viewer.school?.subscriptionStatus ?? "none"}</strong>
            </div>
            <div>
              <span>Workspace</span>
              <strong>{viewer.school?.slug ?? "pending"}</strong>
            </div>
          </div>
        </section>

        <section className="pro-grid">
          <section className="panel">
            <p className="eyebrow">What this dashboard owns</p>
            <div className="clean-list">
              <div className="clean-row">
                <div>
                  <strong>School provisioning</strong>
                  <p>Create the workspace and activate billing.</p>
                </div>
              </div>
              <div className="clean-row">
                <div>
                  <strong>Teacher access</strong>
                  <p>Teachers join with the school workspace code.</p>
                </div>
              </div>
              <div className="clean-row">
                <div>
                  <strong>Student access</strong>
                  <p>Students log in separately and can be linked to seeded student IDs.</p>
                </div>
              </div>
            </div>
          </section>

          <section className="panel">
            <p className="eyebrow">Workspace note</p>
            <p className="empty-state">
              This admin surface is intentionally sparse. The instructional analytics live
              in the teacher dashboard, not here.
            </p>
          </section>
        </section>
      </main>
    </div>
  );
}

function StudentDashboard({ viewer }: { viewer: Viewer }) {
  const studentId = viewer.user?.linkedStudentId ?? "student-A";
  const workspace = useQuery(convexFunctions.studentWorkspace, {
    studentId,
  }) as WorkspaceData | null | undefined;
  const activeInstanceId = workspace?.instances?.[0]?._id ?? null;
  const activeInstance = useQuery(
    convexFunctions.getInstance,
    activeInstanceId ? { instanceId: activeInstanceId as never } : "skip",
  ) as InstanceData | null | undefined;
  const submitAssessment = useMutation(convexFunctions.submitAssessment);
  const [flash, setFlash] = useState<string | null>(null);

  async function handleSubmit(answers: DraftAnswer[]) {
    if (!activeInstanceId) return;
    await submitAssessment({
      instanceId: activeInstanceId as never,
      answers: answers as never,
    });
    setFlash("Assessment submitted. Your teacher can review it now.");
  }

  return (
    <div className="workspace-shell">
      <aside className="workspace-sidebar">
        <div className="sidebar-topline">
          <div>
            <p className="eyebrow">Student Room</p>
            <h1>{workspace?.student.name ?? "Assessment space"}</h1>
          </div>
          <UserButton />
        </div>

        <div className="panel compact-panel">
          <p className="eyebrow">Focus mode</p>
          <p className="micro-copy">
            No analytics noise here. Students only see their current assessment and status.
          </p>
        </div>
      </aside>

      <main className="workspace-main">
        {flash ? <section className="flash-banner">{flash}</section> : null}
        {activeInstance ? (
          <AssessmentPlayer
            evaluating={false}
            instance={activeInstance}
            onEvaluate={async () => {}}
            onSubmit={handleSubmit}
            submitting={false}
          />
        ) : (
          <section className="panel">
            <p className="empty-state">No assigned assessment is available right now.</p>
          </section>
        )}
      </main>
    </div>
  );
}

function SignedInApp() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const viewer = useQuery(convexFunctions.viewer, isAuthenticated ? {} : "skip") as
    | Viewer
    | null
    | undefined;

  if (isLoading || viewer === undefined) {
    return (
      <div className="setup-state">
        <div className="setup-card">
          <p className="eyebrow">Loading</p>
          <h1>Preparing your workspace</h1>
        </div>
      </div>
    );
  }

  if (!viewer?.user?.onboardingCompleted) {
    return <OnboardingFlow />;
  }

  if (viewer.user.role === "school_admin") return <SchoolAdminDashboard viewer={viewer} />;
  if (viewer.user.role === "student") return <StudentDashboard viewer={viewer} />;
  return <TeacherDashboard />;
}

export default function App({ authConfigured }: AppProps) {
  if (!authConfigured) return <EmptyAuthState />;

  return (
    <>
      <ClerkLoading>
        <div className="setup-state">
          <div className="setup-card">
            <p className="eyebrow">Loading</p>
            <h1>Starting authentication</h1>
          </div>
        </div>
      </ClerkLoading>
      <ClerkLoaded>
        <Show when="signed-out">
          <SignedOutLanding />
        </Show>
        <Show when="signed-in">
          <SignedInApp />
        </Show>
      </ClerkLoaded>
    </>
  );
}
