import { describe, expect, test } from "vitest";
import type { HelpAnswer } from "../src/answer-question.ts";
import type { Asker } from "../src/app.ts";
import { type DailyQuestions, dailyLimited } from "../src/daily-limit.ts";
import { HelpProblem } from "../src/help-problem.ts";

const DAILY_LIMIT = 20;
const DECEMBER_22 = new Date("2026-12-22T10:00:00Z");
const aliceAtHome: Asker = {
  ipAddress: "203.0.113.7",
  browserId: "4f1c2e1a-0000-4000-8000-000000000001",
};
const bobAtTheSameCafe: Asker = {
  ipAddress: "203.0.113.7",
  browserId: "4f1c2e1a-0000-4000-8000-000000000002",
};

function questionsCounted() {
  const counts = new Map<string, number>();
  const questions: DailyQuestions = {
    async countIfUnder(asker, day, limit) {
      const key = `${asker}|${day}`;
      const count = counts.get(key) ?? 0;
      if (count >= limit) return false;
      counts.set(key, count + 1);
      return true;
    },
  };
  return { questions, counts };
}

function helpAnswering() {
  const asked: string[] = [];
  return {
    asked,
    help: {
      async ask(question: string): Promise<HelpAnswer> {
        asked.push(question);
        return {
          text: "An answer.",
          uncitedClaims: [],
          usage: { input_tokens: 0, output_tokens: 0 },
        };
      },
    },
  };
}

async function askTimes(
  times: number,
  ask: () => Promise<unknown>,
): Promise<void> {
  for (let question = 0; question < times; question++) await ask();
}

describe("Help limits each person asking to 20 questions a day", () => {
  test("answers all 20 of someone's questions in a day", async () => {
    const { questions } = questionsCounted();
    const { help, asked } = helpAnswering();
    const limited = dailyLimited(help, questions, () => DECEMBER_22);

    await askTimes(DAILY_LIMIT, () =>
      limited.ask("What is Komi?", aliceAtHome),
    );

    expect(asked).toHaveLength(DAILY_LIMIT);
  });

  test("refuses their 21st question that day, without asking the model", async () => {
    const { questions } = questionsCounted();
    const { help, asked } = helpAnswering();
    const limited = dailyLimited(help, questions, () => DECEMBER_22);
    await askTimes(DAILY_LIMIT, () =>
      limited.ask("What is Komi?", aliceAtHome),
    );

    const asking = limited.ask("What is Komi?", aliceAtHome);

    await expect(asking).rejects.toEqual(
      new HelpProblem("daily-limit-reached"),
    );
    expect(asked).toHaveLength(DAILY_LIMIT);
  });

  test("counts someone else in another browser behind the same IP address apart", async () => {
    const { questions } = questionsCounted();
    const { help } = helpAnswering();
    const limited = dailyLimited(help, questions, () => DECEMBER_22);
    await askTimes(DAILY_LIMIT, () =>
      limited.ask("What is Komi?", aliceAtHome),
    );

    const answer = await limited.ask("What is Komi?", bobAtTheSameCafe);

    expect(answer.text).toBe("An answer.");
  });

  test("answers them again the next day", async () => {
    const { questions } = questionsCounted();
    const { help } = helpAnswering();
    let today = DECEMBER_22;
    const limited = dailyLimited(help, questions, () => today);
    await askTimes(DAILY_LIMIT, () =>
      limited.ask("What is Komi?", aliceAtHome),
    );

    today = new Date("2026-12-23T00:00:00Z");
    const answer = await limited.ask("What is Komi?", aliceAtHome);

    expect(answer.text).toBe("An answer.");
  });

  test("never keeps the IP address or browser id, only a digest of them", async () => {
    const { questions, counts } = questionsCounted();
    const { help } = helpAnswering();

    await dailyLimited(help, questions, () => DECEMBER_22).ask(
      "What is Komi?",
      aliceAtHome,
    );

    const [key] = counts.keys();
    expect(key).not.toContain(aliceAtHome.ipAddress);
    expect(key).not.toContain(aliceAtHome.browserId);
  });
});

describe("A follow-up question under the daily limit", () => {
  test("reaches Help with its earlier answers", async () => {
    const { questions } = questionsCounted();
    const earlierSent: unknown[] = [];
    const help = {
      async ask(
        _question: string,
        _asker: unknown,
        earlier?: unknown,
      ): Promise<HelpAnswer> {
        earlierSent.push(earlier);
        return {
          text: "An answer.",
          uncitedClaims: [],
          usage: { input_tokens: 0, output_tokens: 0 },
        };
      },
    };
    const earlier = [
      { question: "What is Komi?", answer: "7.5 points for White." },
    ];

    await dailyLimited(help, questions, () => DECEMBER_22).ask(
      "Why 7.5?",
      aliceAtHome,
      earlier,
    );

    expect(earlierSent).toEqual([earlier]);
  });
});
