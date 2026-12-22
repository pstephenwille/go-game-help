import { describe, expect, test } from "vitest";
import type { HelpAnswer } from "../src/answer-question.ts";
import { type Asker, createApp } from "../src/app.ts";
import { HelpProblem } from "../src/help-problem.ts";
import { assertMatchesContract } from "./support/help-contract.ts";

const NO_USAGE = { input_tokens: 0, output_tokens: 0 };

const IP_ADDRESS = "203.0.113.7";
const BROWSER_ID = "4f1c2e1a-0000-4000-8000-000000000001";

function helpAnswering(text: string) {
  const asked: string[] = [];
  const askers: Asker[] = [];
  const app = createApp({
    async ask(question, asker): Promise<HelpAnswer> {
      asked.push(question);
      askers.push(asker);
      return { text, uncitedClaims: [], usage: NO_USAGE };
    },
  });
  return { app, asked, askers };
}

async function askQuestion(
  app: ReturnType<typeof createApp>,
  body: unknown,
  headers: Record<string, string> = { "help-browser-id": BROWSER_ID },
): Promise<Response> {
  const lambdaEvent = { requestContext: { http: { sourceIp: IP_ADDRESS } } };
  const response = await app.request(
    "/questions",
    {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    },
    { event: lambdaEvent },
  );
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

  test("is counted by the IP address the question came from and the browser id it carries", async () => {
    const { app, askers } = helpAnswering(
      "Press Cancel Challenge on Your Games.",
    );

    await askQuestion(app, { question: "Can I take back a challenge?" });

    expect(askers).toEqual([{ ipAddress: IP_ADDRESS, browserId: BROWSER_ID }]);
  });

  test("is counted by the IP address alone when it carries no browser id", async () => {
    const { app, askers } = helpAnswering(
      "Press Cancel Challenge on Your Games.",
    );

    await askQuestion(app, { question: "Can I take back a challenge?" }, {});

    expect(askers).toEqual([{ ipAddress: IP_ADDRESS }]);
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

describe("After someone has asked Help 20 questions today", () => {
  test("they are told to ask again tomorrow", async () => {
    const app = createApp({
      async ask() {
        throw new HelpProblem("daily-limit-reached");
      },
    });

    const response = await askQuestion(app, { question: "What is Komi?" });

    expect(response.status).toBe(429);
    expect(((await response.json()) as { code: string }).code).toBe(
      "daily-limit-reached",
    );
  });
});

describe("A question Help won't read", () => {
  test.each([
    ["not-in-english", "Как отменить вызов?"],
    ["not-plain-text", "What is komi?\u200b"],
    ["not-plain-text", "What does <script>alert(1)</script> do?"],
  ])(
    "is refused with %s, without asking the model: %s",
    async (code, question) => {
      const { app, asked } = helpAnswering("unused");

      const response = await askQuestion(app, { question });

      expect(response.status).toBe(400);
      expect(((await response.json()) as { code: string }).code).toBe(code);
      expect(asked).toEqual([]);
    },
  );
});

describe("A question Help takes", () => {
  test("reaches the model normalized", async () => {
    const { app, asked } = helpAnswering("Yes.");

    await askQuestion(app, { question: "Can Jose\u0301 play?" });

    expect(asked).toEqual(["Can José play?"]);
  });
});
