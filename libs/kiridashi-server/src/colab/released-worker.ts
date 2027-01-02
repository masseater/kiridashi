import { Array as Arr, Effect, Option, Schema, String as Str, pipe } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";

/** @hime5 kiridashi.colab.releases */
const RELEASES = "https://api.github.com/repos/masseater/kiridashi/releases/tags";

/** @hime5 kiridashi.colab.worker-archive */
const WORKER_ARCHIVE = "kiridashi-worker-linux-x86_64.tar.gz";

/** @hime5 kiridashi.colab.digest-prefix */
const DIGEST_PREFIX = "sha256:";

/** @hime5 kiridashi.colab.release-asset */
const Asset = Schema.Struct({
  name: Schema.String,
  browser_download_url: Schema.String,
  digest: Schema.TemplateLiteral([DIGEST_PREFIX, Schema.String]),
});

/** @hime5 kiridashi.colab.release */
const Release = Schema.Struct({ assets: Schema.Array(Asset) });

/** @stability unstable */
export const releasedWorker = Effect.fn(function* releasedWorker(tag: string) {
  const { assets } = yield* pipe(
    HttpClient.get(`${RELEASES}/${tag}`),
    Effect.flatMap(HttpClientResponse.filterStatusOk),
    Effect.flatMap(HttpClientResponse.schemaBodyJson(Release)),
  );
  return pipe(
    assets,
    Arr.findFirst(({ name }) => name === WORKER_ARCHIVE),
    Option.map((found) => ({
      archiveUrl: found.browser_download_url,
      sha256: pipe(found.digest, Str.slice(DIGEST_PREFIX.length)),
    })),
  );
});
