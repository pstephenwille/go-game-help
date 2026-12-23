/** Claude Haiku 5.5 on the Claude API, which go-game-domain ADR 0020 chose over Bedrock. */
export const HELP_MODEL = {
  id: "claude-haiku-5-5",
  longPromptTokens: 100_000,
  dollarsPerMillionTokens: {
    input: 0.1,
    cacheWrite: 0.125,
    cacheRead: 0.01,
    output: 0.5,
  },
  longPromptDollarsPerMillionTokens: {
    input: 0.5,
    cacheWrite: 0.625,
    cacheRead: 0.05,
    output: 2.5,
  },
};
