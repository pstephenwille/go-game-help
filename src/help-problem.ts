const PROBLEMS = {
  "invalid-question": {
    status: 400,
    title: "Ask a question of 1 to 500 characters",
  },
  "not-in-english": {
    status: 400,
    title: "Help answers questions in English only",
  },
  "not-plain-text": {
    status: 400,
    title: "Ask in plain words, without code or encoded text",
  },
  "daily-limit-reached": {
    status: 429,
    title: "You have asked Help 20 questions today",
  },
  "help-unavailable": {
    status: 503,
    title: "Help is unavailable until next month",
  },
} as const;

export type ProblemCode = keyof typeof PROBLEMS;

export class HelpProblem extends Error {
  readonly code: ProblemCode;

  constructor(code: ProblemCode) {
    super(PROBLEMS[code].title);
    this.code = code;
  }

  get status() {
    return PROBLEMS[this.code].status;
  }
}
