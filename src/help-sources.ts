import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import type Anthropic from "@anthropic-ai/sdk";

export interface SourceFile {
  path: string;
  text: string;
}

const GLOSSARIES = [
  "contexts/gameplay/GLOSSARY.md",
  "contexts/players/GLOSSARY.md",
];
const SITE_TEST_FOLDERS = ["e2e", "test"];
const TEST_FILE = /\.tsx?$/;
const INSTALLED_PACKAGES = `${path.sep}node_modules`;
/** The site's test of Help fakes Help's answers, which Help would otherwise repeat as true. */
const HELP_TEST = "test/help.test.tsx";

export function isLearnedFrom(siteTestPath: string): boolean {
  return siteTestPath !== HELP_TEST;
}
const PASSAGE_BREAK = /\n\s*\n/;

/** Custom content documents are cited by whole block, so one passage is one glossary entry or one test. */
export function toCitableDocument(
  title: string,
  text: string,
): Anthropic.DocumentBlockParam {
  const passages = text
    .split(PASSAGE_BREAK)
    .map((passage) => passage.trim())
    .filter((passage) => passage !== "")
    .map((passage) => ({ type: "text" as const, text: passage }));
  return {
    type: "document",
    source: { type: "content", content: passages },
    title,
    citations: { enabled: true },
  };
}

function filesUnder(root: string, folder: string): string[] {
  if (!existsSync(path.join(root, folder))) {
    throw new Error(
      `${root} has no ${folder} folder: is it a go-game-fe clone?`,
    );
  }
  const entries = readdirSync(path.join(root, folder), {
    recursive: true,
    withFileTypes: true,
  });
  return entries
    .filter((entry) => entry.isFile() && TEST_FILE.test(entry.name))
    .filter((entry) => !entry.parentPath.includes(INSTALLED_PACKAGES))
    .map((entry) =>
      path.relative(root, path.join(entry.parentPath, entry.name)),
    );
}

export function readSiteTests(siteClone: string): SourceFile[] {
  return SITE_TEST_FOLDERS.flatMap((folder) => filesUnder(siteClone, folder))
    .filter(isLearnedFrom)
    .sort()
    .map((file) => ({
      path: file,
      text: readFileSync(path.join(siteClone, file), "utf8"),
    }));
}

function domainPackageFolder(): string {
  const manifest = createRequire(import.meta.url).resolve(
    "@pstephenwille/go-game-domain/package.json",
  );
  return path.dirname(manifest);
}

/** The function's bundle holds a copy of the package's contexts folder, since the bundle has no node_modules. */
export function readGlossaries(folder = domainPackageFolder()): SourceFile[] {
  return GLOSSARIES.map((file) => ({
    path: file,
    text: readFileSync(path.join(folder, file), "utf8"),
  }));
}
