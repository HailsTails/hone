import type { ParserText } from "../../../domain/report/parser-text.ts";
import type { Result } from "../../../domain/result.ts";

export type PackageManifestUnresolved = {
  readonly kind: "package-manifest-unresolved";
  readonly detail: ParserText<"node">;
};

export type PackageManifestPort = {
  readonly read: (request: {
    readonly packageName: string;
    readonly folder: string;
  }) => Result<string, PackageManifestUnresolved>;
};
