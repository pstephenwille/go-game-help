import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { Hono } from "hono";
import type { HelpAnswer } from "./answer-question.ts";
import { signAnswer } from "./answer-signature.ts";
import { readEarlierAnswers } from "./earlier-answers.ts";
import { HelpProblem } from "./help-problem.ts";
import { findQuestionProblem, normalizedQuestion } from "./question-check.ts";

/** Who is asking, as far as Help can tell: enough to count their questions, never to know them. */
export interface Asker {
  ipAddress: string;
  browserId?: string;
}

/** An earlier question and the answer Help gave it, in the same conversation. */
export interface Exchange {
  question: string;
  answer: string;
}

export interface Help {
  ask(
    question: string,
    asker: Asker,
    earlier?: Exchange[],
  ): Promise<HelpAnswer>;
}

const LONGEST_QUESTION = 500;

function readQuestion(body: unknown): string {
  const question = (body as { question?: unknown } | null)?.question;
  if (
    typeof question !== "string" ||
    question.length === 0 ||
    question.length > LONGEST_QUESTION
  ) {
    throw new HelpProblem("invalid-question");
  }
  const normalized = normalizedQuestion(question);
  const problem = findQuestionProblem(normalized);
  if (problem) throw new HelpProblem(problem);
  return normalized;
}

interface Environment {
  Bindings: { event: Pick<APIGatewayProxyEventV2, "requestContext"> };
}

const BROWSER_ID_HEADER = "help-browser-id";

export function createApp(help: Help, signingKey: string) {
  const app = new Hono<Environment>();

  app.post("/questions", async (context) => {
    const body = await context.req.json().catch(() => null);
    const asker: Asker = {
      ipAddress: context.env.event.requestContext.http.sourceIp,
    };
    const browserId = context.req.header(BROWSER_ID_HEADER);
    if (browserId) asker.browserId = browserId;
    const question = readQuestion(body);
    const earlier = readEarlierAnswers(
      (body as { earlierAnswers?: unknown } | null)?.earlierAnswers,
      signingKey,
    );
    const answer = await help.ask(question, asker, earlier);
    return context.json({
      answer: answer.text,
      signature: signAnswer(signingKey, question, answer.text),
    });
  });

  app.onError((error, context) => {
    if (!(error instanceof HelpProblem)) throw error;
    return context.json(
      { title: error.message, status: error.status, code: error.code },
      error.status,
      { "content-type": "application/problem+json" },
    );
  });

  return app;
}
