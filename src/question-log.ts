import type { ProblemCode } from "./help-problem.ts";
import type { AnswerLabels } from "./scope-check.ts";

/** A question Help answered, as the visitor saw the answer. */
export interface AnsweredQuestion extends AnswerLabels {
  outcome: "answered";
  question: string;
  earlierQuestions: string[];
  answer: string;
  uncitedClaims: string[];
  model: string;
}

/** A question refused before it reached the model. */
export interface RefusedQuestion {
  outcome: "refused";
  question: string;
  refusedFor: ProblemCode;
}

/** Holds no IP address or browser id, so no entry can be tied to a person or to another entry. */
export type LoggedQuestion = AnsweredQuestion | RefusedQuestion;

export interface QuestionLog {
  keep(entry: LoggedQuestion): Promise<void>;
}
