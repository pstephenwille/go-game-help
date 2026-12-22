import { Hono } from "hono";
import type { HelpAnswer } from "./answer-question.ts";
import { HelpProblem } from "./help-problem.ts";

export interface Help {
  ask(question: string): Promise<HelpAnswer>;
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
  return question;
}

export function createApp(help: Help) {
  const app = new Hono();

  app.post("/questions", async (context) => {
    const body = await context.req.json().catch(() => null);
    const answer = await help.ask(readQuestion(body));
    return context.json({ answer: answer.text });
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
