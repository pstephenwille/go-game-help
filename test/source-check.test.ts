import { describe, expect, test } from "vitest";
import type { HelpAnswer } from "../src/answer-question.ts";
import type { Help } from "../src/app.ts";
import { sourcesUnnamed } from "../src/source-check.ts";

const ASKER = { ipAddress: "203.0.113.7" };
const USAGE = { input_tokens: 40_000, output_tokens: 120 };
const QUESTION = "Where do I sign out on my phone?";
const NAMING_ITS_SOURCES = "The site's tests show these steps: tap Menu.";
const PLAIN = "On a phone, tap Menu, then Sign out.";

function helpAnsweringInTurn(...texts: string[]) {
  const asked: string[] = [];
  const help: Help = {
    async ask(question): Promise<HelpAnswer> {
      asked.push(question);
      const text = texts[Math.min(asked.length, texts.length) - 1];
      return { text, uncitedClaims: [], usage: USAGE };
    },
  };
  return { help, asked };
}

describe("An answer is checked for naming where Help's knowledge comes from", () => {
  test("an answer that names nothing is shown after one ask", async () => {
    const { help, asked } = helpAnsweringInTurn(PLAIN);

    const answer = await sourcesUnnamed(help).ask(QUESTION, ASKER);

    expect(answer.text).toBe(PLAIN);
    expect(asked).toHaveLength(1);
  });

  test.each([
    "The site's tests show these steps.",
    "The documents don't cover that.",
    "The glossary says komi is 7.5.",
    "The closest rule the glossaries define is Situational Superko.",
  ])("an answer naming its sources is asked again: %s", async (named) => {
    const { help } = helpAnsweringInTurn(named, PLAIN);

    const answer = await sourcesUnnamed(help).ask(QUESTION, ASKER);

    expect(answer.text).toBe(PLAIN);
  });

  test("the answer asked again costs both asks", async () => {
    const { help } = helpAnsweringInTurn(NAMING_ITS_SOURCES, PLAIN);

    const answer = await sourcesUnnamed(help).ask(QUESTION, ASKER);

    expect(answer.usage).toEqual({ input_tokens: 80_000, output_tokens: 240 });
  });

  test("is asked again only once, and the second answer is shown even if it names them too", async () => {
    const { help, asked } = helpAnsweringInTurn(
      NAMING_ITS_SOURCES,
      NAMING_ITS_SOURCES,
      PLAIN,
    );

    const answer = await sourcesUnnamed(help).ask(QUESTION, ASKER);

    expect(asked).toHaveLength(2);
    expect(answer.text).toBe(NAMING_ITS_SOURCES);
  });

  test("a follow-up is asked again with its earlier answers", async () => {
    const earlierSent: unknown[] = [];
    const earlier = [
      { question: "How do I sign in?", answer: "Press Sign in." },
    ];
    const help: Help = {
      async ask(_question, _asker, sent): Promise<HelpAnswer> {
        earlierSent.push(sent);
        return { text: NAMING_ITS_SOURCES, uncitedClaims: [], usage: USAGE };
      },
    };

    await sourcesUnnamed(help).ask(QUESTION, ASKER, earlier);

    expect(earlierSent).toEqual([earlier, earlier]);
  });
});
