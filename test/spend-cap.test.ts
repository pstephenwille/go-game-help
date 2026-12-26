import { describe, expect, test } from "vitest";
import type { HelpAnswer } from "../src/answer-question.ts";
import { HelpProblem } from "../src/help-problem.ts";
import { costInMicrodollars, type MonthlySpend, spendCapped } from "../src/spend-cap.ts";

const DECEMBER = new Date("2026-12-22T10:00:00Z");
const ASKER = { ipAddress: "203.0.113.7" };
const CAP_IN_MICRODOLLARS = 5_000_000;

describe("What an answer costs", () => {
  test("adds up every kind of token at the model's prices, in millionths of a dollar", () => {
    const usage = {
      input_tokens: 1_000,
      cache_creation_input_tokens: 40_000,
      cache_read_input_tokens: 50_000,
      output_tokens: 300,
    };

    expect(costInMicrodollars(usage)).toBe(100 + 5_000 + 500 + 150);
  });

  test("charges every token at the long-prompt prices when the prompt is over 100,000 tokens", () => {
    const usage = {
      input_tokens: 1_000,
      cache_read_input_tokens: 120_000,
      output_tokens: 300,
    };

    expect(costInMicrodollars(usage)).toBe(500 + 6_000 + 750);
  });

  test("counts newly cached tokens toward the 100,000 that make a prompt long", () => {
    const usage = {
      input_tokens: 1_000,
      cache_creation_input_tokens: 120_000,
      output_tokens: 300,
    };

    expect(costInMicrodollars(usage)).toBe(500 + 75_000 + 750);
  });

  test("counts tokens a reply leaves out as none", () => {
    expect(costInMicrodollars({ input_tokens: 10, output_tokens: 2 })).toBe(2);
  });
});

function spendSoFar(microdollars: number) {
  const totals = new Map([["2026-12", microdollars]]);
  const spend: MonthlySpend = {
    async totalFor(month) {
      return totals.get(month) ?? 0;
    },
    async add(month, cost) {
      totals.set(month, (totals.get(month) ?? 0) + cost);
    },
  };
  return { spend, totals };
}

function helpThatCosts(usage: HelpAnswer["usage"]) {
  const asked: string[] = [];
  return {
    asked,
    help: {
      async ask(question: string): Promise<HelpAnswer> {
        asked.push(question);
        return { text: "An answer.", usage };
      },
    },
  };
}

describe("Help under its $5 monthly spend cap", () => {
  const usage = { input_tokens: 1_000, output_tokens: 200 };

  describe("while the month's spending is under the cap", () => {
    test("answers, and adds the answer's cost to the month", async () => {
      const { spend, totals } = spendSoFar(4_000_000);
      const { help } = helpThatCosts(usage);

      const answer = await spendCapped(help, spend, () => DECEMBER).ask("What is Komi?", ASKER);

      expect(answer.text).toBe("An answer.");
      expect(totals.get("2026-12")).toBe(4_000_000 + costInMicrodollars(usage));
    });
  });

  describe("once the month's spending reaches the cap", () => {
    test("is unavailable, without asking the model", async () => {
      const { spend } = spendSoFar(CAP_IN_MICRODOLLARS);
      const { help, asked } = helpThatCosts(usage);

      const asking = spendCapped(help, spend, () => DECEMBER).ask("What is Komi?", ASKER);

      await expect(asking).rejects.toEqual(new HelpProblem("help-unavailable"));
      expect(asked).toEqual([]);
    });
  });

  describe("in a new month", () => {
    test("answers again, counting from nothing", async () => {
      const { spend, totals } = spendSoFar(CAP_IN_MICRODOLLARS);
      const { help } = helpThatCosts(usage);
      const january = new Date("2027-01-01T00:00:00Z");

      await spendCapped(help, spend, () => january).ask("What is Komi?", ASKER);

      expect(totals.get("2027-01")).toBe(costInMicrodollars(usage));
    });
  });
});

describe("A follow-up question under the spend cap", () => {
  test("reaches Help with its earlier answers", async () => {
    const { spend } = spendSoFar(0);
    const earlierSent: unknown[] = [];
    const help = {
      async ask(_question: string, _asker: unknown, earlier?: unknown): Promise<HelpAnswer> {
        earlierSent.push(earlier);
        return {
          text: "An answer.",
          usage: { input_tokens: 0, output_tokens: 0 },
        };
      },
    };
    const earlier = [{ question: "What is Komi?", answer: "7.5 points for White." }];

    await spendCapped(help, spend, () => DECEMBER).ask("Why 7.5?", ASKER, earlier);

    expect(earlierSent).toEqual([earlier]);
  });
});
