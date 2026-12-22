import { randomUUID } from "node:crypto";
import { CreateTableCommand, DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand } from "@aws-sdk/lib-dynamodb";
import { beforeEach, describe, expect, inject, test } from "vitest";
import { DailyQuestionStore } from "../src/daily-question-store.ts";

const database = DynamoDBDocumentClient.from(
  new DynamoDBClient({
    endpoint: inject("dynamoDbEndpoint"),
    region: "us-east-1",
    credentials: { accessKeyId: "local", secretAccessKey: "local" },
  }),
);
const ASKER =
  "9c56cc51b374c3ba189210d5b6d4bf57790d351c96c47c02190ecf1e430635ab";
const LIMIT = 3;

let tableName: string;
let store: DailyQuestionStore;

beforeEach(async () => {
  tableName = `test-${randomUUID()}`;
  await database.send(
    new CreateTableCommand({
      TableName: tableName,
      AttributeDefinitions: [{ AttributeName: "askerDay", AttributeType: "S" }],
      KeySchema: [{ AttributeName: "askerDay", KeyType: "HASH" }],
      BillingMode: "PAY_PER_REQUEST",
    }),
  );
  store = new DailyQuestionStore(database, tableName);
});

describe("Questions counted for one asker on one day", () => {
  test("are counted up to the limit", async () => {
    const counted = [];
    for (let question = 0; question < LIMIT; question++) {
      counted.push(await store.countIfUnder(ASKER, "2026-12-22", LIMIT));
    }

    expect(counted).toEqual([true, true, true]);
  });

  test("are not counted past the limit", async () => {
    for (let question = 0; question < LIMIT; question++)
      await store.countIfUnder(ASKER, "2026-12-22", LIMIT);

    expect(await store.countIfUnder(ASKER, "2026-12-22", LIMIT)).toBe(false);
  });

  test("let no more than the limit through when asked at the same moment", async () => {
    const asking = Array.from({ length: 10 }, () =>
      store.countIfUnder(ASKER, "2026-12-22", LIMIT),
    );

    const counted = await Promise.all(asking);

    expect(counted.filter(Boolean)).toHaveLength(LIMIT);
  });

  test("start again on the next day", async () => {
    for (let question = 0; question < LIMIT; question++)
      await store.countIfUnder(ASKER, "2026-12-22", LIMIT);

    expect(await store.countIfUnder(ASKER, "2026-12-23", LIMIT)).toBe(true);
  });

  test("are deleted by DynamoDB two days after the day, as nothing needs them after it", async () => {
    await store.countIfUnder(ASKER, "2026-12-22", LIMIT);

    const { Item } = await database.send(
      new GetCommand({
        TableName: tableName,
        Key: { askerDay: `${ASKER}|2026-12-22` },
      }),
    );

    expect(Item?.expiresAt).toBe(Date.parse("2026-12-24T00:00:00Z") / 1000);
  });
});
