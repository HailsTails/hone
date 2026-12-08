import type {
  ModuleResolutionHost,
  ParseConfigHost,
  SyntaxApi,
} from "../toolchain/typescript-parse.ts";
import type { WalkerDisk } from "./walker-piece.ts";

export type TypeScriptHost = ParseConfigHost &
  ModuleResolutionHost &
  Required<Pick<ModuleResolutionHost, "directoryExists" | "getCurrentDirectory">>;

export const mapWalkerDiskToTypeScriptHost = (request: {
  readonly syntaxApi: SyntaxApi;
  readonly disk: WalkerDisk;
}): TypeScriptHost => ({
  useCaseSensitiveFileNames: request.syntaxApi.sys.useCaseSensitiveFileNames,
  fileExists: (path) => request.disk.readKind({ path }) === "file",
  directoryExists: (path) => request.disk.readKind({ path }) === "directory",
  readFile: (path) => {
    const text = request.disk.readText({ path });
    return text.outcome === "ok" ? text.value : undefined;
  },
  readDirectory: () => [],
  getCurrentDirectory: () => request.disk.root,
});
