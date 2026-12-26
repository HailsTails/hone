import type { EntryKindPort } from "../../../src/application/ports/file-system/entry-kind-port.ts";
import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import { PATH_SEPARATOR } from "../../../src/domain/repository/path-separator.ts";

export type DiskText = { readonly path: string; readonly text: string };

const mapPathToKey = (path: string): string => path.split(PATH_SEPARATOR).join("/");

export const createBlockFileText = (request: {
  readonly fileText: FileTextPort;
  readonly texts: readonly DiskText[];
}): FileTextPort => {
  const texts = new Map(request.texts.map(({ path, text }) => [mapPathToKey(path), text]));
  return {
    ...request.fileText,
    read: (reading) => {
      const text = texts.get(mapPathToKey(reading.path));
      return text === undefined ? request.fileText.read(reading) : { outcome: "ok", value: text };
    },
  };
};

export const createBlockEntryKind = (request: {
  readonly entryKind: EntryKindPort;
  readonly texts: readonly DiskText[];
}): EntryKindPort => {
  const files = new Set(request.texts.map(({ path }) => mapPathToKey(path)));
  return {
    kindOf: ({ path }) =>
      files.has(mapPathToKey(path)) ? "file" : request.entryKind.kindOf({ path }),
  };
};
