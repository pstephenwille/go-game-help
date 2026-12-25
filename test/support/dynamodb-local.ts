import { GenericContainer, Wait } from "testcontainers";
import type { TestProject } from "vitest/node";

const IMAGE = "amazon/dynamodb-local:3.1.0";
const PORT = 8000;

declare module "vitest" {
  export interface ProvidedContext {
    dynamoDbEndpoint: string;
  }
}

/** The upgrade workflow starts DynamoDB Local itself, because its repair agent may not use Docker. */
export default async function startDynamoDbLocal(project: TestProject) {
  const runningEndpoint = process.env.DYNAMODB_LOCAL_ENDPOINT;
  if (runningEndpoint) {
    project.provide("dynamoDbEndpoint", runningEndpoint);
    return;
  }

  const container = await new GenericContainer(IMAGE).withExposedPorts(PORT).withWaitStrategy(Wait.forListeningPorts()).start();
  project.provide("dynamoDbEndpoint", `http://${container.getHost()}:${container.getMappedPort(PORT)}`);
  return () => container.stop();
}
