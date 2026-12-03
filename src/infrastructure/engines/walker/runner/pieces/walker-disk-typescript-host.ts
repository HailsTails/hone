import type typescript from "typescript";

import type { SyntaxApi } from "../toolchain/typescript-parse.ts";
import type { WalkerDisk } from "./walker-piece.ts";

export type TypeScriptHost = typescript.ParseConfigHost &
  typescript.ModuleResolutionHost &
  Required<Pick<typescript.ModuleResolutionHost, "directoryExists" | "getCurrentDirectory">>;

export const mapWalkerDiskToTypeScriptHost = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly disk: WalkerDisk;
}): TypeScriptHost => ({
  useCaseSensitiveFileNames: request.syntaxApi.sys.useCaseSensitiveFileNames,
  fileExists: (path) => request.disk.kindAt({ path }) === "file",
  directoryExists: (path) => request.disk.kindAt({ path }) === "directory",
  readFile: (path) => {
    const text = request.disk.textAt({ path });
    return text.outcome === "ok" ? text.value : undefined;
  },
  readDirectory: () => [],
  getCurrentDirectory: () => request.disk.root,
});
