import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";
import { beforeAll, describe, expect, test } from "vitest";

const API_URL_PARAMETER = "/go-game/dev/help/api-url";

let apiUrl: string;

beforeAll(async () => {
  const { Parameter } = await new SSMClient({ region: "us-east-1" }).send(
    new GetParameterCommand({ Name: API_URL_PARAMETER }),
  );
  if (!Parameter?.Value)
    throw new Error(
      `${API_URL_PARAMETER} is not set: has go-game-help deployed?`,
    );
  apiUrl = Parameter.Value;
});

function askQuestion(body: unknown): Promise<Response> {
  return fetch(new URL("/questions", apiUrl), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("The deployed Help", () => {
  test("answers a question about the Rules from the glossaries", async () => {
    const response = await askQuestion({
      question: "What's komi and how much is it?",
    });

    expect(response.status).toBe(200);
    expect(((await response.json()) as { answer: string }).answer).toContain(
      "7.5",
    );
  });

  test("refuses an empty question", async () => {
    const response = await askQuestion({ question: "" });

    expect(response.status).toBe(400);
  });
});
