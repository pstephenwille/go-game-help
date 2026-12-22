import { createHash } from "node:crypto";
import type { Asker, Help } from "./app.ts";
import { HelpProblem } from "./help-problem.ts";

export interface DailyQuestions {
  /** Counts one more question for the asker on the day, unless they have reached the limit. */
  countIfUnder(
    askerDigest: string,
    day: string,
    limit: number,
  ): Promise<boolean>;
}

const DAILY_LIMIT = 20;

function dayOf(date: Date): string {
  return date.toISOString().slice(0, "yyyy-mm-dd".length);
}

/** Only a digest is kept, so the count can't be traced back to an IP address or a browser. */
function digestOf({ ipAddress, browserId = "" }: Asker): string {
  return createHash("sha256").update(`${ipAddress}|${browserId}`).digest("hex");
}

export function dailyLimited(
  help: Help,
  questions: DailyQuestions,
  now: () => Date,
): Help {
  return {
    async ask(question, asker, earlier) {
      const counted = await questions.countIfUnder(
        digestOf(asker),
        dayOf(now()),
        DAILY_LIMIT,
      );
      if (!counted) throw new HelpProblem("daily-limit-reached");
      return help.ask(question, asker, earlier);
    },
  };
}
