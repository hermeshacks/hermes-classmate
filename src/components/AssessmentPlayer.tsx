import { useEffect, useMemo, useState } from "react";
import type { AssessmentInstance, DraftAnswer } from "../types";

type AssessmentPlayerProps = {
  instance: AssessmentInstance;
  onSubmit: (answers: DraftAnswer[]) => Promise<void>;
  onEvaluate: () => Promise<void>;
  submitting: boolean;
  evaluating: boolean;
};

const confidenceMarks = ["Unsure", "Maybe", "Confident", "Certain"];

export function AssessmentPlayer({
  instance,
  onSubmit,
  onEvaluate,
  submitting,
  evaluating,
}: AssessmentPlayerProps) {
  const initialAnswers = useMemo(
    () =>
      Object.fromEntries(
        instance.questions.map((question) => [
          question.questionId,
          { questionId: question.questionId, response: "", confidence: 0.5 },
        ]),
      ) as Record<string, DraftAnswer>,
    [instance.questions],
  );
  const [answers, setAnswers] = useState<Record<string, DraftAnswer>>(initialAnswers);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setAnswers(initialAnswers);
    setError(null);
  }, [initialAnswers]);

  const isReadyToSubmit = instance.questions.every(
    (question) => answers[question.questionId]?.response.trim().length > 0,
  );

  return (
    <section className="panel assessment-player">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Assessment Workspace</p>
          <h2>{instance.kind === "baseline" ? "Baseline Diagnostic" : "Personalized Quiz"}</h2>
        </div>
        <div className="pill-row">
          <span className="pill">{instance.status}</span>
          <span className="pill">{instance.totalMarks} marks</span>
        </div>
      </div>

      <div className="question-stack">
        {instance.questions.map((question, index) => {
          const draft = answers[question.questionId];
          return (
            <article className="question-card" key={question.questionId}>
              <div className="question-meta">
                <span>Q{index + 1}</span>
                <span>{question.conceptId}</span>
                <span>{question.type}</span>
                <span>{question.marks} marks</span>
              </div>
              <p className="question-prompt">{question.prompt}</p>

              {question.type === "mcq" && question.options ? (
                <div className="options-grid">
                  {question.options.map((option) => (
                    <label className="option-card" key={option}>
                      <input
                        checked={draft?.response === option}
                        name={question.questionId}
                        onChange={() =>
                          setAnswers((current) => ({
                            ...current,
                            [question.questionId]: {
                              ...current[question.questionId],
                              response: option,
                            },
                          }))
                        }
                        type="radio"
                      />
                      <span>{option}</span>
                    </label>
                  ))}
                </div>
              ) : (
                <label className="field">
                  <span className="field-label">
                    {question.type === "numeric" ? "Numeric response" : "Written response"}
                  </span>
                  {question.type === "numeric" ? (
                    <input
                      className="text-input"
                      inputMode="decimal"
                      onChange={(event) =>
                        setAnswers((current) => ({
                          ...current,
                          [question.questionId]: {
                            ...current[question.questionId],
                            response: event.target.value,
                          },
                        }))
                      }
                      placeholder="Type your answer"
                      value={draft?.response ?? ""}
                    />
                  ) : (
                    <textarea
                      className="text-area"
                      onChange={(event) =>
                        setAnswers((current) => ({
                          ...current,
                          [question.questionId]: {
                            ...current[question.questionId],
                            response: event.target.value,
                          },
                        }))
                      }
                      placeholder="Show your thinking clearly"
                      rows={question.type === "reasoning" ? 6 : 4}
                      value={draft?.response ?? ""}
                    />
                  )}
                </label>
              )}

              <label className="field">
                <span className="field-label">
                  Confidence: {confidenceMarks[Math.round((draft?.confidence ?? 0.5) * 3)]}
                </span>
                <input
                  max="1"
                  min="0"
                  onChange={(event) =>
                    setAnswers((current) => ({
                      ...current,
                      [question.questionId]: {
                        ...current[question.questionId],
                        confidence: Number(event.target.value),
                      },
                    }))
                  }
                  step="0.25"
                  type="range"
                  value={draft?.confidence ?? 0.5}
                />
              </label>
            </article>
          );
        })}
      </div>

      {error ? <p className="error-text">{error}</p> : null}

      <div className="action-row">
        <button
          className="primary-button"
          disabled={!isReadyToSubmit || submitting}
          onClick={async () => {
            try {
              setError(null);
              await onSubmit(Object.values(answers));
            } catch (submitError) {
              setError(
                submitError instanceof Error ? submitError.message : "Unable to submit answers.",
              );
            }
          }}
          type="button"
        >
          {submitting ? "Submitting..." : "Submit answers"}
        </button>
        <button
          className="secondary-button"
          disabled={instance.status !== "submitted" || evaluating}
          onClick={async () => {
            try {
              setError(null);
              await onEvaluate();
            } catch (evaluationError) {
              setError(
                evaluationError instanceof Error
                  ? evaluationError.message
                  : "Unable to evaluate this assessment.",
              );
            }
          }}
          type="button"
        >
          {evaluating ? "Evaluating..." : "Run evaluation"}
        </button>
      </div>
    </section>
  );
}
