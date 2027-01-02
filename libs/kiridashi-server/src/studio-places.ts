import { Context } from "effect";

export class StudioPlaces extends Context.Service<
  StudioPlaces,
  {
    readonly dataDirectory: string;
    readonly workerPath: string;
    readonly webRoot: string;
    readonly port: number;
    readonly releaseTag: string;
  }
>()("@kiridashi/server/studio-places/StudioPlaces") {}
