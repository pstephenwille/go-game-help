import { AnthropicBedrock } from "@anthropic-ai/bedrock-sdk";
import type { HelpModel } from "./answer-question.ts";

const AWS_REGION = "us-east-1";

/** bedrock-runtime, not bedrock-mantle: only bedrock-runtime serves Haiku 4.5 to this account. */
export function bedrockModel(): HelpModel {
  const client = new AnthropicBedrock({ awsRegion: AWS_REGION });
  return { create: (request) => client.messages.create(request) };
}
