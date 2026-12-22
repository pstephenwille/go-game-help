import Anthropic from "@anthropic-ai/sdk";
import type { HelpModel } from "./answer-question.ts";

/** The client finds its credentials itself: ANTHROPIC_API_KEY on Lambda, the `ant auth login` sign-in on a developer's machine. */
export function claudeModel(): HelpModel {
  const client = new Anthropic();
  return { create: (request) => client.messages.create(request) };
}
