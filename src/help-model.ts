/**
 * Haiku 4.5 stands in for Haiku 5.5, the model ADR 0018 chose, until Bedrock
 * lets this account call 5.5. Switching is a change here, then a run of the answer checks.
 */
export const HELP_MODEL = {
  id: "global.anthropic.claude-haiku-4-5-20251001-v1:0",
  foundationModelId: "anthropic.claude-haiku-4-5-20251001-v1:0",
  dollarsPerMillionTokens: {
    input: 1,
    cacheWrite: 1.25,
    cacheRead: 0.1,
    output: 5,
  },
};
