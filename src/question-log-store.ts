import { randomUUID } from "node:crypto";
import { type DynamoDBDocumentClient, PutCommand } from "@aws-sdk/lib-dynamodb";
import type { LoggedQuestion, QuestionLog } from "./question-log.ts";

const KEPT_FOR_DAYS = 30;
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;
const MILLISECONDS_PER_SECOND = 1000;

/** DynamoDB's time to live reads whole seconds since the epoch. */
function expiryOf(askedAt: Date): number {
  return Math.floor(
    (askedAt.getTime() + KEPT_FOR_DAYS * MILLISECONDS_PER_DAY) /
      MILLISECONDS_PER_SECOND,
  );
}

export class QuestionLogStore implements QuestionLog {
  readonly #database: DynamoDBDocumentClient;
  readonly #tableName: string;
  readonly #now: () => Date;

  constructor(
    database: DynamoDBDocumentClient,
    tableName: string,
    now: () => Date,
  ) {
    this.#database = database;
    this.#tableName = tableName;
    this.#now = now;
  }

  async keep(entry: LoggedQuestion): Promise<void> {
    const askedAt = this.#now();
    await this.#database.send(
      new PutCommand({
        TableName: this.#tableName,
        Item: {
          id: randomUUID(),
          ...entry,
          askedAt: askedAt.toISOString(),
          expiresAt: expiryOf(askedAt),
        },
      }),
    );
  }
}
