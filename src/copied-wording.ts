import type { SourceFile } from "./help-sources.ts";

const GLOSSARY_DEFINITION = /^\*\*.+\*\*:\n(.+)$/gm;
const SENTENCE_BREAK = /(?<=\.)\s+/;
const PASSAGE_BREAK = /\n\s*\n/;
const CLAUSE_BREAK = ", ";
/** Shorter sentences, such as "It is illegal.", leave no other way to say them. */
const SHORTEST_COPY_WORDS = 8;

function withoutFinalPeriod(sentence: string): string {
  return sentence.trim().replace(/\.$/, "");
}

function definitionSentences(glossary: SourceFile): string[] {
  return [...glossary.text.matchAll(GLOSSARY_DEFINITION)].flatMap(([, definition = ""]) => definition.split(SENTENCE_BREAK));
}

/** A name is often copied without its situation, so "In a real Game, a Pass…" is also looked for as "a Pass…". */
function withAndWithoutItsSituations(testName: string): string[] {
  const clauses = testName.split(CLAUSE_BREAK);
  return [...clauses.keys()].map((clausesDropped) => clauses.slice(clausesDropped).join(CLAUSE_BREAK));
}

function testNames(digestedTest: SourceFile): string[] {
  return digestedTest.text.split(PASSAGE_BREAK).flatMap((passage) => {
    const [testName = ""] = passage.trim().split("\n");
    return withAndWithoutItsSituations(testName);
  });
}

/** Messages the site shows are left out, since Help is meant to quote those exactly. */
export function sentencesHelpCouldCopy(glossaries: SourceFile[], digestedTests: SourceFile[]): string[] {
  return [...glossaries.flatMap(definitionSentences), ...digestedTests.flatMap(testNames)]
    .map(withoutFinalPeriod)
    .filter((sentence) => sentence.split(/\s+/).length >= SHORTEST_COPY_WORDS);
}

export function findCopiedSentences(answer: string, couldCopy: string[]): string[] {
  const answerInLowerCase = answer.toLowerCase();
  const copied = couldCopy.filter((sentence) => answerInLowerCase.includes(sentence.toLowerCase()));
  return copied.filter((sentence) => !copied.some((longer) => longer !== sentence && longer.endsWith(sentence)));
}
