import {
  type DynamoDBDocumentClient,
  GetCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import type { MonthlySpend } from "./spend-cap.ts";

export class MonthlySpendStore implements MonthlySpend {
  readonly #database: DynamoDBDocumentClient;
  readonly #tableName: string;

  constructor(database: DynamoDBDocumentClient, tableName: string) {
    this.#database = database;
    this.#tableName = tableName;
  }

  async totalFor(month: string): Promise<number> {
    const { Item } = await this.#database.send(
      new GetCommand({
        TableName: this.#tableName,
        Key: { month },
        ConsistentRead: true,
      }),
    );
    return Item?.microdollars ?? 0;
  }

  /** ADD is atomic, so answers finishing at the same moment never overwrite each other's cost. */
  async add(month: string, microdollars: number): Promise<void> {
    await this.#database.send(
      new UpdateCommand({
        TableName: this.#tableName,
        Key: { month },
        UpdateExpression: "ADD microdollars :cost",
        ExpressionAttributeValues: { ":cost": microdollars },
      }),
    );
  }
}
