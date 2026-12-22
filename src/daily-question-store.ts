import { ConditionalCheckFailedException } from "@aws-sdk/client-dynamodb";
import {
  type DynamoDBDocumentClient,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import type { DailyQuestions } from "./daily-limit.ts";

const KEPT_FOR_DAYS = 2;
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

/** DynamoDB's time to live reads whole seconds since the epoch. */
function expiryOf(day: string): number {
  return (
    (Date.parse(`${day}T00:00:00Z`) + KEPT_FOR_DAYS * MILLISECONDS_PER_DAY) /
    1000
  );
}

export class DailyQuestionStore implements DailyQuestions {
  readonly #database: DynamoDBDocumentClient;
  readonly #tableName: string;

  constructor(database: DynamoDBDocumentClient, tableName: string) {
    this.#database = database;
    this.#tableName = tableName;
  }

  /** The condition and the increment are one atomic update, so no two questions take the last place. */
  async countIfUnder(
    askerDigest: string,
    day: string,
    limit: number,
  ): Promise<boolean> {
    try {
      await this.#database.send(
        new UpdateCommand({
          TableName: this.#tableName,
          Key: { askerDay: `${askerDigest}|${day}` },
          UpdateExpression: "ADD questions :one SET expiresAt = :expiresAt",
          ConditionExpression:
            "attribute_not_exists(questions) OR questions < :limit",
          ExpressionAttributeValues: {
            ":one": 1,
            ":limit": limit,
            ":expiresAt": expiryOf(day),
          },
        }),
      );
      return true;
    } catch (error) {
      if (error instanceof ConditionalCheckFailedException) return false;
      throw error;
    }
  }
}
