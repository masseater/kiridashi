import { ONE } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, MutableList, Option, Schema, String as Str, pipe } from "effect";
import { TestClock } from "effect/testing";
import { http } from "msw/http";
import { setupServer } from "msw/node";
import { ws } from "msw/ws";
import { afterAll, afterEach, beforeAll } from "vite-plus/test";

import { MAX_REMOTE_UPLOAD_BYTES } from "#/stage-executor.ts";

/** @hime5 kiridashi.colab.fake.service */
const SERVICE = "https://colaboratory.googleapis.com/v1beta";

/** @hime5 kiridashi.colab.fake.runtime */
const RUNTIME = "https://localhost:48123";

/** @hime5 kiridashi.colab.fake.far-future */
export const FAR_FUTURE = "2999-01-01T00:00:00Z";

/** @hime5 kiridashi.colab.fake.over-upload-limit */
export const OVER_UPLOAD_LIMIT = MAX_REMOTE_UPLOAD_BYTES + ONE;

/** @hime5 kiridashi.colab.fake.vram-mebibytes */
const VRAM_MEBIBYTES = "40960\n";

/** @hime5 kiridashi.colab.fake.status */
const STATUS = { notFound: 404, broken: 500, quota: 429 } as const;

/** @hime5 kiridashi.colab.fake.uploaded-file */
const UploadedFile = Schema.Struct({ content: Schema.optionalKey(Schema.String) });

/** @hime5 kiridashi.colab.fake.decode-upload */
const decodeUpload = Schema.decodeUnknownEffect(UploadedFile);

/** @hime5 kiridashi.colab.fake.shell-message */
const ShellMessage = Schema.Struct({ channel: Schema.Literal("shell") });

/** @hime5 kiridashi.colab.fake.parse-shell-message */
const parseShellMessage = Schema.decodeUnknownOption(Schema.fromJsonString(ShellMessage));

const isShellMessage = (data: unknown): boolean => Option.isSome(parseShellMessage(data));

/** @hime5 kiridashi.colab.fake.remote-result */
const REMOTE_RESULT = `{"type":"progress","percent":50,"detail":"separate"}\n{"type":"result","payload":{"where":"colab"}}\n`;

/** @hime5 kiridashi.colab.fake.network */
const network = setupServer();

/** @hime5 kiridashi.colab.fake.channels */
const channels = ws.link("wss://localhost:48123/api/kernels/:id/channels");

beforeAll(() => {
  network.listen({ onUnhandledFrame: "error" });
});

afterEach(() => {
  network.resetHandlers();
});

afterAll(() => {
  network.close();
});

/** @hime5 kiridashi.colab.fake.fake-colab */
export type FakeColab = Readonly<{
  calls: MutableList.MutableList<string>;
  scripts: MutableList.MutableList<string>;
  isStageLost: boolean;
  existing: readonly string[];
}>;

const pathOf = (url: string): string => new URL(url).pathname;

const idOf = (url: string): string =>
  pipe(
    pathOf(url),
    Str.split("/"),
    Arr.last,
    Option.getOrElse(() => ""),
  );

const isBootstrap = ({ scripts }: FakeColab): boolean =>
  pipe(MutableList.toArray(scripts), Arr.last, Option.exists(Str.includes("nvidia-smi")));

const fileAnswer = (fake: FakeColab, path: string): Response => {
  if (fake.isStageLost && !isBootstrap(fake)) {
    return new Response("", { status: STATUS.broken });
  }
  if (Str.endsWith("/exit")(path)) {
    return new Response("0\n");
  }
  if (Str.endsWith("/stdout")(path) && isBootstrap(fake)) {
    return new Response(VRAM_MEBIBYTES);
  }
  if (Str.endsWith("/stdout")(path)) {
    return new Response(REMOTE_RESULT);
  }
  return new Response("vocals");
};

const record = ({ calls }: FakeColab, call: string): void => {
  MutableList.append(calls, call);
};

const serveService = (fake: FakeColab): void => {
  const listed = pipe(
    fake.existing,
    Arr.map((id) => ({ name: `runtimes/${id}` })),
  );
  network.use(
    http.post(`${SERVICE}/runtimes`, ({ request: { url } }) => {
      record(fake, "create");
      return Response.json({ name: `operations/${new URL(url).searchParams.get("runtimeId")}` });
    }),
    http.get(`${SERVICE}/operations/:id`, ({ request: { url } }) =>
      Response.json({ name: idOf(url), done: true }),
    ),
    http.get(`${SERVICE}/runtimes`, () => Response.json({ runtimes: listed })),
    http.get(`${SERVICE}/runtimes/:id`, ({ request: { url } }) =>
      Response.json({
        name: `runtimes/${idOf(url)}`,
        connectionInfo: { token: "obviously-fake", url: RUNTIME, expireTime: FAR_FUTURE },
      }),
    ),
    http.delete(`${SERVICE}/runtimes/:id`, ({ request: { url } }) => {
      record(fake, `delete ${idOf(url)}`);
      return Response.json({});
    }),
  );
};

const keepScript = ({ scripts }: FakeColab, url: string, content: string): void => {
  if (Str.endsWith("/run.sh")(pathOf(url))) {
    MutableList.append(scripts, content);
  }
};

const serveRuntime = (fake: FakeColab): void => {
  network.use(
    http.put(`${RUNTIME}/api/contents/:path+`, ({ request: uploaded }) =>
      pipe(
        Effect.promise(() => uploaded.json()),
        Effect.flatMap((body) => decodeUpload(body)),
        Effect.map(({ content = "" }) => {
          keepScript(fake, uploaded.url, content);
          return Response.json({});
        }),
        Effect.runPromise,
      ),
    ),
    http.post(`${RUNTIME}/api/kernels`, () => Response.json({ id: "kernel" })),
    http.get(`${RUNTIME}/files/:path+`, ({ request: { url } }) => fileAnswer(fake, pathOf(url))),
    channels.addEventListener("connection", ({ client }) => {
      client.addEventListener("message", ({ data }) => {
        if (isShellMessage(data)) {
          client.send(`{"header":{"msg_type":"status"},"content":{}}`);
          client.send(`{"header":{"msg_type":"execute_reply"},"content":{"status":"ok"}}`);
        }
      });
    }),
  );
};

export const fakeColab = (changes: Partial<FakeColab>): FakeColab => {
  const fake = {
    calls: MutableList.make<string>(),
    scripts: MutableList.make<string>(),
    isStageLost: false,
    existing: [],
    ...changes,
  };
  serveService(fake);
  serveRuntime(fake);
  return fake;
};

/** @hime5 kiridashi.colab.fake.breathe */
const breathe = Effect.callback<unknown>((resume) => {
  setImmediate(() => {
    resume(Effect.void);
  });
});

export const whileTimePasses = <Value, Err, Req>(
  effect: Effect.Effect<Value, Err, Req>,
): Effect.Effect<Value, Err, Req> =>
  pipe(
    TestClock.adjust("100 millis"),
    Effect.andThen(breathe),
    Effect.forever,
    Effect.raceFirst(effect),
  );
