import { Array as Arr, Option, Predicate, Record as Rec, Schema, pipe } from "effect";
import type { Schema as SchemaTypes } from "effect";

import type { StageJobRequest } from "./stage-executor.ts";

/** @hime5 kiridashi.executor.named-path */
export type NamedPath = Readonly<{ logicalName: string; path: string }>;

export const inputReference = (logicalName: string): string => `input:${logicalName}`;

export const outputReference = (logicalName: string): string => `output:${logicalName}`;

const isJsonList = Schema.is(Schema.Array(Schema.Json));

const isJsonRecord = Schema.is(Schema.Record(Schema.String, Schema.Json));

const mapStrings = (json: SchemaTypes.Json, change: (text: string) => string): SchemaTypes.Json => {
  if (Predicate.isString(json)) {
    return change(json);
  }
  if (isJsonList(json)) {
    return pipe(
      json,
      Arr.map((item) => mapStrings(item, change)),
    );
  }
  if (isJsonRecord(json)) {
    return pipe(
      json,
      Rec.map((item) => mapStrings(item, change)),
    );
  }
  return json;
};

export const withPaths = (
  manifest: SchemaTypes.Json,
  inputs: readonly NamedPath[],
  outputs: readonly NamedPath[],
): SchemaTypes.Json => {
  const paths = Rec.fromEntries([
    ...pipe(
      inputs,
      Arr.map(({ logicalName, path }) => [inputReference(logicalName), path] as const),
    ),
    ...pipe(
      outputs,
      Arr.map(({ logicalName, path }) => [outputReference(logicalName), path] as const),
    ),
  ]);
  return mapStrings(manifest, (text) =>
    pipe(
      paths,
      Rec.get(text),
      Option.getOrElse(() => text),
    ),
  );
};

export const pathsByName = (paths: readonly NamedPath[]): Readonly<Record<string, string>> =>
  Rec.fromEntries(
    pipe(
      paths,
      Arr.map(({ logicalName, path }) => [logicalName, path] as const),
    ),
  );

export const withFields = (
  manifest: SchemaTypes.Json,
  change: (
    fields: Readonly<Record<string, SchemaTypes.Json>>,
  ) => Readonly<Record<string, SchemaTypes.Json>>,
): SchemaTypes.Json => {
  if (isJsonRecord(manifest)) {
    return change(manifest);
  }
  return manifest;
};

export const subcommandOf = ({
  stage,
  manifestJson,
}: Pick<typeof StageJobRequest.Type, "stage" | "manifestJson">): string => {
  if (stage === "vlm" && isJsonRecord(manifestJson) && "question" in manifestJson) {
    return "vlm-ask";
  }
  return stage;
};
