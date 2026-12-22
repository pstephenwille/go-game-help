import { randomUUID } from "node:crypto";
import { CreateTableCommand, DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, ScanCommand } from "@aws-sdk/lib-dynamodb";
import { beforeEach, describe, expect, inject, test } from "vitest";
import type { AnsweredQuestion } from "../src/question-log.ts";
import { QuestionLogStore } from "../src/question-log-store.ts";

const database = DynamoDBDocumentClient.from(
  new DynamoDBClient({
    endpoint: inject("dynamoDbEndpoint"),
    region: "us-east-1",
    credentials: { accessKeyId: "local", secretAccessKey: "local" },
  }),
);
const ASKED_AT = new Date("2026-12-23T15:04:05.000Z");

let tableName: string;
let store: QuestionLogStore;

beforeEach(async () => {
  tableName = `test-${randomUUID()}`;
  await database.send(
    new CreateTableCommand({
      TableName: tableName,
      AttributeDefinitions: [{ AttributeName: "id", AttributeType: "S" }],
      KeySchema: [{ AttributeName: "id", KeyType: "HASH" }],
      BillingMode: "PAY_PER_REQUEST",
    }),
  );
  store = new QuestionLogStore(database, tableName, () => ASKED_AT);
});

async function keptEntries() {
  const { Items } = await database.send(
    new ScanCommand({ TableName: tableName }),
  );
  return Items ?? [];
}

describe("A question kept in the log", () => {
  const answered: AnsweredQuestion = {
    outcome: "answered",
    question: "Where is that on my phone?",
    earlierQuestions: ["How do I challenge a friend?"],
    answer: "Press Menu, then Your Games.",
    questionLanguage: "english",
    answerScope: "site",
    uncitedClaims: [],
    model: "global.anthropic.claude-haiku-4-5-20251001-v1:0",
  };

  test("is kept with when it was asked", async () => {
    await store.keep(answered);

    expect(await keptEntries()).toEqual([
      expect.objectContaining({
        ...answered,
        askedAt: "2026-12-23T15:04:05.000Z",
      }),
    ]);
  });

  test("is kept apart from the same question asked again", async () => {
    await store.keep(answered);
    await store.keep(answered);

    expect(await keptEntries()).toHaveLength(2);
  });

  test("is deleted by DynamoDB 30 days after it was asked", async () => {
    await store.keep({
      outcome: "refused",
      question: "Как отменить вызов?",
      refusedFor: "not-in-english",
    });

    const [entry] = await keptEntries();
    expect(entry?.expiresAt).toBe(
      Date.parse("2027-01-22T15:04:05.000Z") / 1000,
    );
  });
});
