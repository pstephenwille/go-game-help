import { describe, expect, test } from "vitest";
import type { HelpAnswer } from "../src/answer-question.ts";
import { createApp } from "../src/app.ts";
import { HelpProblem } from "../src/help-problem.ts";
import { assertMatchesContract } from "./support/help-contract.ts";

const NO_USAGE = { input_tokens: 0, output_tokens: 0 };

function helpAnswering(text: string) {
  const asked: string[] = [];
  const app = createApp({
    async ask(question): Promise<HelpAnswer> {
      asked.push(question);
      return { text, uncitedClaims: [], usage: NO_USAGE };
    },
  });
  return { app, asked };
}

async function askQuestion(
  app: ReturnType<typeof createApp>,
  body: unknown,
): Promise<Response> {
  const response = await app.request("/questions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  await assertMatchesContract("/questions", response);
  return response;
}

describe("A visitor asks Help a question", () => {
  test("gets Help's answer", async () => {
    const { app } = helpAnswering("Press Cancel Challenge on Your Games.");

    const response = await askQuestion(app, {
      question: "Can I take back a challenge?",
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      answer: "Press Cancel Challenge on Your Games.",
    });
  });

  describe("a question Help can't take", () => {
    test.each([
      ["missing", {}],
      ["empty", { question: "" }],
      ["longer than 500 characters", { question: "a".repeat(501) }],
      ["not text", { question: 42 }],
    ])(
      "is refused when %s, without asking the model",
      async (_situation, body) => {
        const { app, asked } = helpAnswering("unused");

        const response = await askQuestion(app, body);

        expect(response.status).toBe(400);
        expect(((await response.json()) as { code: string }).code).toBe(
          "invalid-question",
        );
        expect(asked).toEqual([]);
      },
    );
  });
});

describe("Once Help has reached its spending limit for the month", () => {
  test("a visitor is told Help is unavailable", async () => {
    const app = createApp({
      async ask() {
        throw new HelpProblem("help-unavailable");
      },
    });

    const response = await askQuestion(app, { question: "What is Komi?" });

    expect(response.status).toBe(503);
    expect(((await response.json()) as { code: string }).code).toBe(
      "help-unavailable",
    );
  });
});
