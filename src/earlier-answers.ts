import { type EarlierAnswer, isSignedByHelp } from "./answer-signature.ts";
import type { Exchange } from "./app.ts";
import { HelpProblem } from "./help-problem.ts";

const MOST_EARLIER_ANSWERS = 5;
const LONGEST_QUESTION = 500;
const LONGEST_ANSWER = 8000;

function isText(value: unknown, longest: number): value is string {
  return (
    typeof value === "string" && value.length > 0 && value.length <= longest
  );
}

function isEarlierAnswer(value: unknown): value is EarlierAnswer {
  const { question, answer, signature } = (value ?? {}) as Partial<
    Record<keyof EarlierAnswer, unknown>
  >;
  return (
    isText(question, LONGEST_QUESTION) &&
    isText(answer, LONGEST_ANSWER) &&
    typeof signature === "string"
  );
}

/**
 * The conversation lives in the browser, so only answers carrying Help's own
 * signature come back into the prompt; a made-up answer could carry instructions.
 */
export function readEarlierAnswers(
  earlierAnswers: unknown,
  signingKey: string,
): Exchange[] {
  if (earlierAnswers === undefined) return [];
  if (
    !Array.isArray(earlierAnswers) ||
    earlierAnswers.length > MOST_EARLIER_ANSWERS
  ) {
    throw new HelpProblem("invalid-question");
  }
  if (!earlierAnswers.every(isEarlierAnswer))
    throw new HelpProblem("invalid-question");
  return earlierAnswers
    .filter((earlier) => isSignedByHelp(signingKey, earlier))
    .map(({ question, answer }) => ({ question, answer }));
}
