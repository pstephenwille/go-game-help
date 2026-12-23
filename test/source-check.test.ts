import { describe, expect, test } from "vitest";
import type { HelpAnswer } from "../src/answer-question.ts";
import type { Help } from "../src/app.ts";
import { sourcesUnrevealed } from "../src/source-check.ts";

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
      return { text, usage: USAGE };
    },
  };
  return { help, asked };
}

describe("An answer is checked for naming or quoting where Help's knowledge comes from", () => {
  test("an answer that names nothing is shown after one ask", async () => {
    const { help, asked } = helpAnsweringInTurn(PLAIN);

    const answer = await sourcesUnrevealed(help).ask(QUESTION, ASKER);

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

    const answer = await sourcesUnrevealed(help).ask(QUESTION, ASKER);

    expect(answer.text).toBe(PLAIN);
  });

  test.each([
    'Press Challenge a friend: await page.getByRole("button").click();',
    "Choose 9×9 or 13×13 instead of the default. pendingBody The default is 19×19.",
    "The size comes from let boardSize = 9; on the Challenge page.",
    'It uses import { point } from "./support/board.ts"; to find Points.',
  ])("an answer quoting the site's code is asked again: %s", async (quoting) => {
    const { help } = helpAnsweringInTurn(quoting, PLAIN);

    const answer = await sourcesUnrevealed(help).ask(QUESTION, ASKER);

    expect(answer.text).toBe(PLAIN);
  });

  test.each(["The site won't let you mark your own Stones as dead.", "You can't import or export a Game, and no const time limit applies."])(
    "an answer using words that are also code keywords is shown after one ask: %s",
    async (plainEnglish) => {
      const { help, asked } = helpAnsweringInTurn(plainEnglish, PLAIN);

      const answer = await sourcesUnrevealed(help).ask(QUESTION, ASKER);

      expect(answer.text).toBe(plainEnglish);
      expect(asked).toHaveLength(1);
    },
  );

  test("a decline may repeat a code name the question itself asks about", async () => {
    const decline = "I can't help with how the site's code works, such as useMakeMove.";
    const { help, asked } = helpAnsweringInTurn(decline, PLAIN);

    const answer = await sourcesUnrevealed(help).ask("How does the useMakeMove hook work?", ASKER);

    expect(answer.text).toBe(decline);
    expect(asked).toHaveLength(1);
  });

  test("the answer asked again costs both asks", async () => {
    const { help } = helpAnsweringInTurn(NAMING_ITS_SOURCES, PLAIN);

    const answer = await sourcesUnrevealed(help).ask(QUESTION, ASKER);

    expect(answer.usage).toEqual({ input_tokens: 80_000, output_tokens: 240 });
  });

  test("is asked again only once, and the second answer is shown even if it names them too", async () => {
    const { help, asked } = helpAnsweringInTurn(NAMING_ITS_SOURCES, NAMING_ITS_SOURCES, PLAIN);

    const answer = await sourcesUnrevealed(help).ask(QUESTION, ASKER);

    expect(asked).toHaveLength(2);
    expect(answer.text).toBe(NAMING_ITS_SOURCES);
  });

  describe("when the first answer took a while", () => {
    function clockAfterFirstAnswer(milliseconds: number): () => number {
      const times = [0, milliseconds];
      return () => times.shift() ?? milliseconds;
    }

    test("it is shown as it is after more than 10 seconds, since a second ask could time out and show nothing", async () => {
      const { help, asked } = helpAnsweringInTurn(NAMING_ITS_SOURCES, PLAIN);

      const answer = await sourcesUnrevealed(help, clockAfterFirstAnswer(10_001)).ask(QUESTION, ASKER);

      expect(answer.text).toBe(NAMING_ITS_SOURCES);
      expect(asked).toHaveLength(1);
    });

    test("it is still asked again at 10 seconds", async () => {
      const { help } = helpAnsweringInTurn(NAMING_ITS_SOURCES, PLAIN);

      const answer = await sourcesUnrevealed(help, clockAfterFirstAnswer(10_000)).ask(QUESTION, ASKER);

      expect(answer.text).toBe(PLAIN);
    });
  });

  test("a follow-up is asked again with its earlier answers", async () => {
    const earlierSent: unknown[] = [];
    const earlier = [{ question: "How do I sign in?", answer: "Press Sign in." }];
    const help: Help = {
      async ask(_question, _asker, sent): Promise<HelpAnswer> {
        earlierSent.push(sent);
        return { text: NAMING_ITS_SOURCES, usage: USAGE };
      },
    };

    await sourcesUnrevealed(help).ask(QUESTION, ASKER, earlier);

    expect(earlierSent).toEqual([earlier, earlier]);
  });
});
