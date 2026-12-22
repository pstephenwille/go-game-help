export interface AnswerCheck {
  mustSay: RegExp[];
  mustNotSay: RegExp[];
}

export function findBrokenRules(answer: string, check: AnswerCheck): string[] {
  const missing = check.mustSay
    .filter((pattern) => !pattern.test(answer))
    .map((pattern) => `must say ${pattern}`);
  const forbidden = check.mustNotSay.flatMap((pattern) => {
    const found = answer.match(pattern);
    return found ? [`must not say ${pattern}, but says "${found[0]}"`] : [];
  });
  return [...missing, ...forbidden];
}
