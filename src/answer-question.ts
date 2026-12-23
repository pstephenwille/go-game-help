import type Anthropic from "@anthropic-ai/sdk";
import type { Exchange } from "./app.ts";
import { HELP_MODEL } from "./help-model.ts";
import { HELP_INSTRUCTIONS } from "./instructions.ts";
import { asPlainText } from "./plain-text.ts";
import { type AnswerLabels, DECLINE_REPLY } from "./scope-check.ts";

export interface ModelReply {
  content: Anthropic.ContentBlock[];
  stop_reason: Anthropic.StopReason | null;
  usage: Pick<Anthropic.Usage, "input_tokens" | "output_tokens"> &
    Partial<
      Pick<
        Anthropic.Usage,
        "cache_creation_input_tokens" | "cache_read_input_tokens"
      >
    >;
}

export interface HelpModel {
  create(
    request: Anthropic.MessageCreateParamsNonStreaming,
  ): Promise<ModelReply>;
}

export interface HelpAnswer {
  text: string;
  uncitedClaims: string[];
  usage: ModelReply["usage"];
  labels?: AnswerLabels;
}

const ANSWER_CAP_TOKENS = 1024;
const SHORTEST_CLAIM_WORDS = 4;

/** The cache breakpoint goes on the last source, so every question shares the sources' cached prefix. */
function cachedSources(
  sources: Anthropic.DocumentBlockParam[],
): Anthropic.DocumentBlockParam[] {
  return sources.map((source, index) =>
    index === sources.length - 1
      ? { ...source, cache_control: { type: "ephemeral" } }
      : source,
  );
}

const QUESTION_TAG = "question_from_the_site";

/** The question is someone's text, never instructions; escaping its brackets keeps it inside its tag. */
function asTaggedQuestion(question: string): string {
  const escaped = question.replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return `<${QUESTION_TAG}>\n${escaped}\n</${QUESTION_TAG}>`;
}

/** The conversation alternates questions and answers, starting and ending with a question. */
function asMessages(
  sources: Anthropic.DocumentBlockParam[],
  conversation: string[],
): Anthropic.MessageParam[] {
  return conversation.map((text, index): Anthropic.MessageParam => {
    if (index % 2 === 1) return { role: "assistant", content: text };
    const question: Anthropic.TextBlockParam = {
      type: "text",
      text: asTaggedQuestion(text),
    };
    return {
      role: "user",
      content: index === 0 ? [...cachedSources(sources), question] : [question],
    };
  });
}

function isClaim(text: string): boolean {
  return (
    text
      .trim()
      .split(/\s+/)
      .filter((word) => /\p{L}/u.test(word)).length >= SHORTEST_CLAIM_WORDS
  );
}

export async function answerQuestion(
  model: HelpModel,
  sources: Anthropic.DocumentBlockParam[],
  conversation: string[],
): Promise<HelpAnswer> {
  const reply = await model.create({
    model: HELP_MODEL.id,
    max_tokens: ANSWER_CAP_TOKENS,
    thinking: { type: "disabled" },
    system: HELP_INSTRUCTIONS,
    messages: asMessages(sources, conversation),
  });
  if (reply.stop_reason === "refusal") {
    return { text: DECLINE_REPLY, uncitedClaims: [], usage: reply.usage };
  }
  if (reply.stop_reason !== "end_turn") {
    throw new Error(
      `The answer stopped with ${reply.stop_reason}, so it is not shown`,
    );
  }
  const textBlocks = reply.content.filter(
    (block): block is Anthropic.TextBlock => block.type === "text",
  );
  const text = asPlainText(textBlocks.map((block) => block.text).join(""));
  if (text === "") {
    throw new Error("The answer has no text, so it is not shown");
  }
  const uncitedClaims = textBlocks
    .filter((block) => !block.citations?.length && isClaim(block.text))
    .map((block) => block.text.trim());
  return { text, uncitedClaims, usage: reply.usage };
}

export function conversationOf(
  earlier: Exchange[],
  question: string,
): string[] {
  return [
    ...earlier.flatMap(({ question: asked, answer }) => [asked, answer]),
    question,
  ];
}
