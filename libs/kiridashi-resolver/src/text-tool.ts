import type { CallToolResult, Tool } from "@modelcontextprotocol/sdk/types.js";
import { Effect, Schema, pipe } from "effect";
import type { Context } from "effect";

import type { ResolverError } from "./resolver-error.ts";

/** @hime5 kiridashi.resolver.encode-answer */
const encodeAnswer = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));

/** @hime5 kiridashi.resolver.plain-fields */
type PlainFields = Readonly<Record<string, Schema.ConstraintCodec<unknown, unknown>>>;

export type TextTool<Fields extends PlainFields, Req> = Readonly<{
  name: string;
  description: string;
  input: Schema.Struct<Fields>;
  answer: (input: Schema.Struct<Fields>["Type"]) => Effect.Effect<unknown, ResolverError, Req>;
}>;

/** @hime5 kiridashi.resolver.offered-tool */
export type OfferedTool = Readonly<{
  listing: Tool;
  call: (received: unknown) => Effect.Effect<CallToolResult>;
}>;

const answerText = (text: string, isError: boolean): CallToolResult => ({
  content: [{ type: "text", text }],
  isError,
});

const inputSchemaOf = (input: Schema.Constraint): Tool["inputSchema"] => {
  const { schema, definitions } = Schema.toJsonSchemaDocument(input);
  return { ...schema, $defs: definitions, type: "object" };
};

export const textTool = <Fields extends PlainFields, Req>(
  { name, description, input, answer }: TextTool<Fields, Req>,
  context: Context.Context<Req>,
): OfferedTool => ({
  listing: {
    name,
    description,
    inputSchema: inputSchemaOf(input),
    _meta: { "anthropic/alwaysLoad": true },
  },
  call: (received) =>
    pipe(
      Schema.decodeUnknownEffect(input)(received),
      Effect.flatMap(answer),
      Effect.flatMap(encodeAnswer),
      Effect.match({
        onFailure: ({ message }) => answerText(message, true),
        onSuccess: (text) => answerText(text, false),
      }),
      Effect.provide(context),
    ),
});
