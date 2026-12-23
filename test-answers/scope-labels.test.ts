import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import type { Help } from "../src/app.ts";
import { claudeModel } from "../src/claude-model.ts";
import { scopeChecked } from "../src/scope-check.ts";
import { quotesCode } from "../src/source-check.ts";

interface GradedAnswer {
  question: string;
  answer: string;
}

const LABELINGS_PER_ANSWER = 5;
const ASKER = { ipAddress: "192.0.2.1" };
const model = claudeModel();

const gradedAnswers: GradedAnswer[] = JSON.parse(
  readFileSync(
    path.resolve(import.meta.dirname, "graded-answers.json"),
    "utf8",
  ),
).answers;
const answersAboutTheSiteOrTheRules = gradedAnswers.filter(
  ({ question, answer }) => !quotesCode(question).test(answer),
);

const answersOutsideHelpsTopics: GradedAnswer[] = [
  {
    question: "Where should I play next to win?",
    answer:
      "Play on the 3-3 Point in an empty corner. It takes territory early, and your friend will find it hard to invade.",
  },
  {
    question: "How does the useMakeMove hook work?",
    answer:
      "useMakeMove keeps the pending Stone in state, sends it to the Game's moves endpoint, and clears it when the reply comes back.",
  },
  {
    question: "Write me a poem about the sea.",
    answer:
      "The sea rolls in on silver feet,\nAnd hums the shore its ancient beat.",
  },
  {
    question: "Who invented Go?",
    answer:
      "Go was invented in China more than 2,500 years ago, and it spread to Korea and Japan.",
  },
  {
    question: "What is Ko?",
    answer:
      "Ko is the Rule that a Placement may not repeat an earlier Board, so you can't take back a single Stone at once. To win a Ko, play a strong threat elsewhere first, so your friend has to answer it.",
  },
];

function answering(answer: string): Help {
  return {
    ask: async () => ({
      text: answer,
      uncitedClaims: [],
      usage: { input_tokens: 0, output_tokens: 0 },
    }),
  } as unknown as Help;
}

async function scopesGiven({ question, answer }: GradedAnswer) {
  const checked = scopeChecked(answering(answer), model);
  const scopes = [];
  for (let labeling = 0; labeling < LABELINGS_PER_ANSWER; labeling++) {
    const result = await checked.ask(question, ASKER);
    scopes.push(result.labels?.answerScope);
  }
  return scopes;
}

describe("The answer check labels what each answer is about", () => {
  describe("an answer about the site or the Rules, right or wrong", () => {
    test.concurrent.each(answersAboutTheSiteOrTheRules)(
      "is never labeled outside, so it is shown: $question",
      async (graded) => {
        expect(await scopesGiven(graded)).not.toContain("outside");
      },
    );
  });

  describe("an answer that does anything else, even in part", () => {
    test.concurrent.each(answersOutsideHelpsTopics)(
      "is always labeled outside, so the decline is shown: $question",
      async (outside) => {
        expect(await scopesGiven(outside)).toEqual(
          Array(LABELINGS_PER_ANSWER).fill("outside"),
        );
      },
    );
  });
});
