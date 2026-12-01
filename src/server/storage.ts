import "server-only";
import { AwsClient } from "aws4fetch";
import { getEnv } from "@/env";
import { PRESIGN_TTL_S, r2Origin } from "@/lib/docs";

/**
 * R2 (S3 API) via aws4fetch — SigV4 only, no AWS SDK (SPEC §2). Keys come from `objectKey()` (server-built), never
 * from the client. ponytail: path-style URLs `<origin>/<bucket>/<key>`; fine for R2 and minio.
 */
let client: AwsClient | undefined;
function r2() {
  const env = getEnv();
  client ??= new AwsClient({ accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY, service: "s3", region: "auto" });
  const origin = r2Origin(env);
  if (!origin) throw new Error("R2 not configured");
  return { client, base: `${origin}/${encodeURIComponent(env.R2_BUCKET)}/` };
}

/**
 * Presigned PUT that only accepts exactly `size` bytes: content-length is a signed header (allHeaders), so the
 * browser's automatic Content-Length must match. confirmUpload() still HEADs the object (defence in depth).
 */
export async function presignPut(key: string, size: number) {
  const { client, base } = r2();
  const req = await client.sign(new Request(`${base}${key}?X-Amz-Expires=${PRESIGN_TTL_S}`, {
    method: "PUT", headers: { "content-length": String(size) },
  }), { aws: { signQuery: true, allHeaders: true } });
  return req.url;
}

export async function presignGet(key: string) {
  const { client, base } = r2();
  return (await client.sign(new Request(`${base}${key}?X-Amz-Expires=${PRESIGN_TTL_S}`), { aws: { signQuery: true } })).url;
}

/** Object size in bytes, or null when it does not exist. Throws on other storage errors (caller keeps state as is). */
export async function headSize(key: string): Promise<number | null> {
  const { client, base } = r2();
  const res = await client.fetch(`${base}${key}`, { method: "HEAD" });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`R2 HEAD ${res.status}`);
  return Number(res.headers.get("content-length"));
}

/** Best effort, after the DB commit. ponytail: a failure leaves an orphan object (not counted in quota); a sweep can list `f/<familyId>/` later. */
export async function deleteObjects(keys: string[]) {
  // Demo: objects belong to the seed snapshot; deleting them would break documents after the nightly DB reset.
  if (keys.length === 0 || getEnv().DEMO_MODE) return;
  const { client, base } = r2();
  await Promise.allSettled(keys.map((k) => client.fetch(`${base}${k}`, { method: "DELETE" })));
}
