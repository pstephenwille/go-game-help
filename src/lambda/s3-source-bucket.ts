import {
  GetObjectCommand,
  ListObjectsV2Command,
  S3Client,
} from "@aws-sdk/client-s3";
import type { SourceBucket } from "../site-tests-bucket.ts";

export function s3SourceBucket(bucketName: string): SourceBucket {
  const s3 = new S3Client();
  return {
    async listKeys(prefix) {
      const keys: string[] = [];
      let continuationToken: string | undefined;
      do {
        const page = await s3.send(
          new ListObjectsV2Command({
            Bucket: bucketName,
            Prefix: prefix,
            ContinuationToken: continuationToken,
          }),
        );
        keys.push(
          ...(page.Contents ?? []).flatMap((object) =>
            object.Key ? [object.Key] : [],
          ),
        );
        continuationToken = page.NextContinuationToken;
      } while (continuationToken);
      return keys;
    },
    async read(key) {
      const object = await s3.send(
        new GetObjectCommand({ Bucket: bucketName, Key: key }),
      );
      if (!object.Body)
        throw new Error(`${bucketName} returned no body for ${key}`);
      return object.Body.transformToString("utf8");
    },
  };
}
