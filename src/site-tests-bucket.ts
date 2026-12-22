import { isLearnedFrom, type SourceFile } from "./help-sources.ts";

export interface SourceBucket {
  listKeys(prefix: string): Promise<string[]>;
  read(key: string): Promise<string>;
}

export const SITE_TESTS_PREFIX = "site-tests/";

export async function readSiteTestsFromBucket(
  bucket: SourceBucket,
  bucketName: string,
): Promise<SourceFile[]> {
  const keys = (await bucket.listKeys(SITE_TESTS_PREFIX))
    .filter((key) => isLearnedFrom(key.slice(SITE_TESTS_PREFIX.length)))
    .sort();
  if (keys.length === 0) {
    throw new Error(
      `${bucketName} has no site tests under ${SITE_TESTS_PREFIX}: deploy go-game-fe to upload them`,
    );
  }
  return Promise.all(
    keys.map(async (key) => ({
      path: key.slice(SITE_TESTS_PREFIX.length),
      text: await bucket.read(key),
    })),
  );
}
