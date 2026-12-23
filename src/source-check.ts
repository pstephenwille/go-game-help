import type { Help } from "./app.ts";
import { addedUsage } from "./scope-check.ts";

export const NAMES_ITS_SOURCES =
  /\b(tests?|documents?|glossar(y|ies)|files?)\b/i;

/**
 * Haiku 5.5 names its documents and tests despite its instructions, and a
 * second ask usually words the answer without them. Only one more ask is
 * made, so a stubborn answer costs at most twice; it is then shown as it is.
 */
export function sourcesUnnamed(help: Help): Help {
  return {
    async ask(question, asker, earlier) {
      const first = await help.ask(question, asker, earlier);
      if (!NAMES_ITS_SOURCES.test(first.text)) return first;
      const second = await help.ask(question, asker, earlier);
      return { ...second, usage: addedUsage(first.usage, second.usage) };
    },
  };
}
