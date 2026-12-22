import { createHmac, timingSafeEqual } from "node:crypto";

export interface EarlierAnswer {
  question: string;
  answer: string;
  signature: string;
}

/** Signing the pair as JSON keeps the boundary between question and answer, so no text can move across it. */
export function signAnswer(
  signingKey: string,
  question: string,
  answer: string,
): string {
  return createHmac("sha256", signingKey)
    .update(JSON.stringify([question, answer]))
    .digest("base64url");
}

/** A comparison in constant time gives away nothing about how close a forged signature came. */
export function isSignedByHelp(
  signingKey: string,
  { question, answer, signature }: EarlierAnswer,
): boolean {
  const expected = Buffer.from(signAnswer(signingKey, question, answer));
  const given = Buffer.from(signature);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
