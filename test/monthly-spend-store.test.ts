import { randomUUID } from "node:crypto";
import { CreateTableCommand, DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { beforeEach, describe, expect, inject, test } from "vitest";
import { MonthlySpendStore } from "../src/monthly-spend-store.ts";

const database = DynamoDBDocumentClient.from(
  new DynamoDBClient({
    endpoint: inject("dynamoDbEndpoint"),
    region: "us-east-1",
    credentials: { accessKeyId: "local", secretAccessKey: "local" },
  }),
);

let store: MonthlySpendStore;

beforeEach(async () => {
  const tableName = `test-${randomUUID()}`;
  await database.send(
    new CreateTableCommand({
      TableName: tableName,
      AttributeDefinitions: [{ AttributeName: "month", AttributeType: "S" }],
      KeySchema: [{ AttributeName: "month", KeyType: "HASH" }],
      BillingMode: "PAY_PER_REQUEST",
    }),
  );
  store = new MonthlySpendStore(database, tableName);
});

describe("Help's spending, kept by month", () => {
  test("is nothing for a month with no answers yet", async () => {
    expect(await store.totalFor("2026-12")).toBe(0);
  });

  test("adds up every answer's cost in the month", async () => {
    await store.add("2026-12", 72_500);
    await store.add("2026-12", 7_500);

    expect(await store.totalFor("2026-12")).toBe(80_000);
  });

  test("keeps each month's total apart", async () => {
    await store.add("2026-12", 72_500);
    await store.add("2027-01", 7_500);

    expect(await store.totalFor("2026-12")).toBe(72_500);
  });

  test("counts answers added at the same moment, losing none", async () => {
    const answers = Array.from({ length: 20 }, () =>
      store.add("2026-12", 1_000),
    );

    await Promise.all(answers);

    expect(await store.totalFor("2026-12")).toBe(20_000);
  });
});
