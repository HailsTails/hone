import type { EntryKindPort } from "../../../../../application/ports/file-system/entry-kind-port.ts";
import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import type { WalkerDisk } from "./walker-piece.ts";

export const CASE_ROOT = "/repository";

export const portsDisk = (request: {
  readonly root: string;
  readonly entryKind: EntryKindPort;
  readonly fileText: FileTextPort;
  readonly readRealPath: WalkerDisk["readRealPath"];
}): WalkerDisk => ({
  root: request.root.split("\\").join("/"),
  readKind: ({ path }) => request.entryKind.kindOf({ path }),
  readText: ({ path }) => {
    const text = request.fileText.read({ path });
    return text.outcome === "failed"
      ? { outcome: "failed", error: { detail: text.error.detail } }
      : text;
  },
  readRealPath: request.readRealPath,
});

const foldersHolding = (request: { readonly path: string }): readonly string[] => {
  const segments = request.path.split("/");
  return segments.slice(1, -1).map((_, depth) => segments.slice(0, depth + 2).join("/"));
};

const mapPathThroughLinks = (request: {
  readonly root: string;
  readonly links: readonly (readonly [string, string])[];
  readonly path: string;
}): string => {
  const link = request.links.find(([from]) => {
    const linked = `${request.root}/${from}`;
    return request.path === linked || request.path.startsWith(`${linked}/`);
  });
  if (link === undefined) return request.path;
  const [from, to] = link;
  return `${request.root}/${to}${request.path.slice(request.root.length + from.length + 1)}`;
};

export const textsDisk = (request: {
  readonly root: string;
  readonly texts: Readonly<Record<string, string>>;
  readonly links?: Readonly<Record<string, string>>;
}): WalkerDisk => {
  const files = new Map(
    Object.entries(request.texts).map(([file, text]) => [`${request.root}/${file}`, text]),
  );
  const links = Object.entries(request.links ?? {});
  const folders = new Set([
    request.root,
    ...[...files.keys(), ...links.map(([from]) => `${request.root}/${from}`)].flatMap((path) =>
      foldersHolding({ path }),
    ),
  ]);
  const readRealPath = ({ path }: { readonly path: string }): string =>
    mapPathThroughLinks({ root: request.root, links, path });
  return {
    root: request.root,
    readKind: ({ path }) => {
      const real = readRealPath({ path });
      if (files.has(real)) {
        return "file";
      }
      return folders.has(real) ? "directory" : "absent";
    },
    readText: ({ path }) => {
      const text = files.get(readRealPath({ path }));
      return text === undefined
        ? { outcome: "failed", error: { detail: `${path} is not a file` } }
        : { outcome: "ok", value: text };
    },
    readRealPath,
  };
};
