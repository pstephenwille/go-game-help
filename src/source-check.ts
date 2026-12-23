import type { Help } from "./app.ts";
import { addedUsage } from "./scope-check.ts";

export const NAMES_ITS_SOURCES = /\b(tests?|documents?|glossar(y|ies)|files?)\b/i;

const CODE_SYNTAX = /\bawait\b|\bgetBy\w+\(|\.\w+\(\)|=>|\b(const|let)\s+\w+\s*=|\b(import|export)\s+(\{|\*|type\b|default\b)/;
const CAMEL_CASE_NAME = /\b[a-z]+[A-Z]\w*/g;

/**
 * Calls, arrow functions, declarations and camelCase names are signs of code
 * quoted from the site's tests. A keyword alone is not, since "let you" is
 * English. A name the question itself asks about, such as useMakeMove, may be
 * repeated in the answer that declines it.
 */
export function quotesCode(question: string): RegExp {
  const askedNames = question.match(CAMEL_CASE_NAME) ?? [];
  const exceptAsked = askedNames.map((name) => `(?!${name}\\b)`).join("");
  return new RegExp(`${CODE_SYNTAX.source}|\\b${exceptAsked}[a-z]+[A-Z]\\w*`);
}

/** The function stops after 29 seconds, and the slowest answer in the trials took 15. */
const LONGEST_FIRST_ANSWER_TO_ASK_AGAIN_MILLISECONDS = 10_000;

function revealsItsSources(question: string, answer: string): boolean {
  return NAMES_ITS_SOURCES.test(answer) || quotesCode(question).test(answer);
}

/**
 * Haiku 5.5 names its documents and tests, and sometimes quotes their code,
 * despite its instructions; a second ask usually answers without them. Only
 * one more ask is made, so a stubborn answer costs at most twice; it is then
 * shown as it is.
 */
export function sourcesUnrevealed(help: Help, now: () => number = Date.now): Help {
  return {
    async ask(question, asker, earlier) {
      const startedAt = now();
      const first = await help.ask(question, asker, earlier);
      const tookTooLongToAskAgain = now() - startedAt > LONGEST_FIRST_ANSWER_TO_ASK_AGAIN_MILLISECONDS;
      if (tookTooLongToAskAgain || !revealsItsSources(question, first.text)) return first;
      const second = await help.ask(question, asker, earlier);
      return { ...second, usage: addedUsage(first.usage, second.usage) };
    },
  };
}
