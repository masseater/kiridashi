import { tool } from "@anthropic-ai/claude-agent-sdk";
import type { SdkMcpToolDefinition } from "@anthropic-ai/claude-agent-sdk";
import { Effect, Record as Rec, Schema, SchemaAST, pipe } from "effect";
import type { Context } from "effect";
import { fromJSONSchema } from "zod";
import type { ZodType } from "zod";

import type { ResolverError } from "./resolver-error.ts";

/** @hime5 kiridashi.resolver.tool-answer */
type ToolAnswer = Readonly<{ content: { type: "text"; text: string }[]; isError: boolean }>;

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

const answerText = (text: string, isError: boolean): ToolAnswer => ({
  content: [{ type: "text", text }],
  isError,
});

const zodField = (field: Schema.Constraint): ZodType => {
  const { schema, definitions } = Schema.toJsonSchemaDocument(field);
  const zodType = fromJSONSchema({ ...schema, $defs: definitions });
  if (SchemaAST.isOptional(field.ast)) {
    return zodType.optional();
  }
  return zodType;
};

export const textTool = <Fields extends PlainFields, Req>(
  { name, description, input, answer }: TextTool<Fields, Req>,
  context: Context.Context<Req>,
): SdkMcpToolDefinition =>
  tool(name, description, pipe(input.fields, Rec.map(zodField)), (received) =>
    pipe(
      Schema.decodeUnknownEffect(input)(received),
      Effect.flatMap(answer),
      Effect.flatMap(encodeAnswer),
      Effect.match({
        onFailure: ({ message }) => answerText(message, true),
        onSuccess: (text) => answerText(text, false),
      }),
      Effect.runPromiseWith(context),
    ),
  );
