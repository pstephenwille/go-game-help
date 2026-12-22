import type { HelpAnswer } from "./answer-question.ts";
import type { Help } from "./app.ts";
import { HELP_MODEL } from "./help-model.ts";
import { HelpProblem } from "./help-problem.ts";

/** Whole millionths of a dollar, so monthly totals add up exactly. */
export interface MonthlySpend {
  totalFor(month: string): Promise<number>;
  add(month: string, microdollars: number): Promise<void>;
}

const MONTHLY_CAP_IN_MICRODOLLARS = 5_000_000;

/**
 * A price per million tokens is also the cost in microdollars of one token.
 * A prompt over the long-prompt size, cached parts included, is charged the higher prices for every token.
 */
export function costInMicrodollars(usage: HelpAnswer["usage"]): number {
  const cacheWrites = usage.cache_creation_input_tokens ?? 0;
  const cacheReads = usage.cache_read_input_tokens ?? 0;
  const promptTokens = usage.input_tokens + cacheWrites + cacheReads;
  const prices =
    promptTokens > HELP_MODEL.longPromptTokens
      ? HELP_MODEL.longPromptDollarsPerMillionTokens
      : HELP_MODEL.dollarsPerMillionTokens;
  return Math.round(
    usage.input_tokens * prices.input +
      cacheWrites * prices.cacheWrite +
      cacheReads * prices.cacheRead +
      usage.output_tokens * prices.output,
  );
}

function monthOf(date: Date): string {
  return date.toISOString().slice(0, "yyyy-mm".length);
}

/**
 * The cap is checked before asking and the cost added after, so questions
 * asked at the same moment can pass it by a few answers' cost, cents at most.
 */
export function spendCapped(
  help: Help,
  spend: MonthlySpend,
  now: () => Date,
): Help {
  return {
    async ask(question, asker, earlier) {
      const month = monthOf(now());
      if ((await spend.totalFor(month)) >= MONTHLY_CAP_IN_MICRODOLLARS) {
        throw new HelpProblem("help-unavailable");
      }
      const answer = await help.ask(question, asker, earlier);
      await spend.add(month, costInMicrodollars(answer.usage));
      return answer;
    },
  };
}
