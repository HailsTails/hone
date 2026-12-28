import type { Anchor } from "../../../../../domain/finding/anchor.ts";
import type { ChangedFiles } from "../../../../../domain/repository/changed-files.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import type { CheckHit } from "../../../../../domain/runner/check-observations.ts";
import type { PieceFailure } from "../../../../../domain/runner/piece-failure-types.ts";
import type { GeneratedFiles, Layer } from "../../../../../domain/settings/conventions.ts";
import type { FolderFixtures } from "../../../../../domain/settings/folder-fixtures.ts";
import type { TestFiles } from "../../../../../domain/settings/test-files.ts";
import type {
  CommentRange,
  Program,
  SyntaxApi,
  SyntaxNode,
  SyntaxTree,
} from "../toolchain/typescript-parse.ts";
import type { CodeLine } from "./code-text.ts";

export type PieceHit = Omit<CheckHit, "file">;

export type WalkerFile = {
  readonly file: RepoPath;
  readonly readText: () => Result<string, PieceFailure>;
};

export type SourceObservers = {
  readonly readNode?: (request: { readonly node: SyntaxNode }) => void;
  readonly readNodeEnd?: (request: { readonly node: SyntaxNode }) => void;
  readonly readComment?: (request: { readonly range: CommentRange }) => void;
  readonly readHits: () => readonly PieceHit[];
};

export type TypedFile = {
  readonly program: Program;
  readonly sourceFile: SyntaxTree;
  readonly createAnchor: (request: { readonly position: number }) => Anchor;
};

export type PreparedFileCheck =
  | { readonly kind: "skipped" }
  | { readonly kind: "complete"; readonly hits: readonly PieceHit[] }
  | {
      readonly kind: "syntax";
      readonly createObservers: (request: {
        readonly sourceFile: SyntaxTree;
        readonly createAnchor: (request: { readonly position: number }) => Anchor;
      }) => SourceObservers;
    }
  | {
      readonly kind: "code-lines";
      readonly mapCodeLinesToHits: (request: {
        readonly codeLines: readonly CodeLine[];
      }) => readonly PieceHit[];
    }
  | {
      readonly kind: "typed";
      readonly mapTypesToHits: (request: TypedFile) => readonly PieceHit[];
    };

export type PreparedWalkerCheck = {
  readonly createFileCheck: (request: WalkerFile) => Result<PreparedFileCheck, PieceFailure>;
  readonly readHits: () => Result<readonly CheckHit[], PieceFailure>;
};

export type PreparedOwnFileCheck = Exclude<PreparedFileCheck, { readonly kind: "typed" }>;

export type PreparedPerFileCheck = {
  readonly createFileCheck: (request: WalkerFile) => Result<PreparedOwnFileCheck, PieceFailure>;
};

export type WalkerDisk = {
  readonly root: string;
  readonly readKind: (request: { readonly path: string }) => "file" | "directory" | "absent";
  readonly readText: (request: {
    readonly path: string;
  }) => Result<string, { readonly detail: string }>;
  readonly readRealPath: (request: { readonly path: string }) => string;
};

export type WalkerRepository = {
  readonly files: readonly RepoPath[];
  readonly readPresence: (request: { readonly file: RepoPath }) => "present" | "absent";
  readonly disk: WalkerDisk;
  readonly testFiles: TestFiles;
  readonly readChangedFiles: () => ChangedFiles;
};

export type FileFacts = {
  readonly testFiles: TestFiles;
  readonly layers?: readonly Layer[];
  readonly generated?: readonly GeneratedFiles[];
  readonly fixtures?: readonly FolderFixtures[];
};

export type WholeRunWalkerPiece = {
  readonly createPreparedCheck: (request: {
    readonly bindings: readonly CheckBinding[];
    readonly repository: WalkerRepository;
    readonly syntaxApi: SyntaxApi;
    readonly layers?: readonly Layer[];
    readonly uncheckedFiles?: readonly RepoPath[];
    readonly generated?: readonly GeneratedFiles[];
    readonly fixtures?: readonly FolderFixtures[];
  }) => Result<PreparedWalkerCheck, PieceFailure>;
};

export type PerFileWalkerPiece = {
  readonly createPerFileCheck: (
    request: FileFacts & {
      readonly bindings: readonly CheckBinding[];
      readonly syntaxApi: SyntaxApi;
    },
  ) => Result<PreparedPerFileCheck, PieceFailure>;
};

export type WalkerPiece = WholeRunWalkerPiece | PerFileWalkerPiece;
