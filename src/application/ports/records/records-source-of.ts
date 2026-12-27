import type { RuleContent } from "../../../domain/language-layer/rule-content.ts";
import type { Check, Symptom } from "../../../domain/language-layer/symptom-catalogue.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { DirectoryPort } from "../file-system/directory-port.ts";
import type { FileTextPort } from "../file-system/file-text-port.ts";
import type { GitPort, GitTreePort } from "../git-port.ts";
import type { PathPort } from "../host/path-port.ts";
import type { FoundTreeExceptions } from "../upgrade/exception-repository.ts";
import type { FoundTreeTextPort } from "../upgrade/found-tree-text.ts";
import type { FoundTreeRecordsSource, RecordsSource } from "./records-source.ts";

export type RecordsFolderPorts = {
  readonly fileText: Pick<FileTextPort, "exists" | "read">;
  readonly directory: Pick<DirectoryPort, "list">;
  readonly git: Pick<GitPort, "textInBase">;
  readonly gitTree: GitTreePort;
  readonly path: Pick<PathPort, "join" | "resolve">;
};

export type RecordsFolderContent = Pick<RuleContent<keyof Symptom, Check>, "symptom" | "catalogue">;

export type RecordsFolderRequest = RecordsFolderPorts & {
  readonly repoRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly content: RecordsFolderContent;
};

export type RecordsSourceOf = (request: RecordsFolderRequest) => RecordsSource;

export type CreateFoundTreeRecordsSource = (
  request: RecordsFolderRequest,
) => FoundTreeRecordsSource;

export type FoundTreeRecordsSourceOf = (request: {
  readonly recordsSourceOf: RecordsSourceOf;
  readonly exceptionsOf: (request: { readonly repoRoot: AbsolutePath }) => FoundTreeExceptions;
  readonly foundTree: FoundTreeTextPort;
}) => CreateFoundTreeRecordsSource;
