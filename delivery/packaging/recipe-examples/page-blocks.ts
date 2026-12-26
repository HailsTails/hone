import { repoPathSchema } from "../../../src/infrastructure/hone-records-folder/repo-path.ts";
import type { ConfigFile, PageBlock } from "./example-block.ts";

export type PageBlocks = {
  readonly before: PageBlock | undefined;
  readonly after: readonly PageBlock[];
  readonly misnamedFiles: readonly string[];
};

type Span = { readonly start: number; readonly end: number };

type ReadBlock = Span &
  (
    | { readonly kind: "typescript"; readonly source: string }
    | { readonly kind: "config"; readonly config: ConfigFile }
    | { readonly kind: "misnamed"; readonly file: string }
  );

const FENCED_BLOCK = /^```(?:ts|jsonc (?<file>\S+))\n(?<source>[\s\S]*?)^```$/gm;

const mapMatchToRead = (match: RegExpExecArray): ReadBlock => {
  const span = { start: match.index, end: match.index + match[0].length };
  const source = match.groups?.["source"] ?? "";
  const named = match.groups?.["file"];
  if (named === undefined) return { ...span, kind: "typescript", source };
  const file = repoPathSchema.safeParse(named);
  return file.success
    ? { ...span, kind: "config", config: { file: file.data, text: source } }
    : { ...span, kind: "misnamed", file: named };
};

type ReadPair = { readonly block: ReadBlock; readonly prior: ReadBlock | undefined };

const mapPairToPageBlocks = (request: {
  readonly text: string;
  readonly blocks: readonly PageBlock[];
  readonly pair: ReadPair;
}): readonly PageBlock[] => {
  const { text, blocks, pair } = request;
  const { block, prior } = pair;
  if (block.kind === "misnamed") return blocks;
  if (block.kind === "typescript") return [...blocks, { kind: "typescript", source: block.source }];
  const previous = blocks.at(-1);
  return previous?.kind === "configs" &&
    prior?.kind === "config" &&
    text.slice(prior.end, block.start).trim() === ""
    ? [...blocks.slice(0, -1), { kind: "configs", files: [...previous.files, block.config] }]
    : [...blocks, { kind: "configs", files: [block.config] }];
};

const mapReadToPageBlocks = (request: {
  readonly text: string;
  readonly read: readonly ReadBlock[];
}): readonly PageBlock[] =>
  request.read
    .map((block, index): ReadPair => ({ block, prior: request.read[index - 1] }))
    .reduce<readonly PageBlock[]>(
      (blocks, pair) => mapPairToPageBlocks({ text: request.text, blocks, pair }),
      [],
    );

export const mapPageToBlocks = (request: { readonly text: string }): PageBlocks => {
  const text = request.text.replaceAll("\r\n", "\n");
  const read = [...text.matchAll(FENCED_BLOCK)].map(mapMatchToRead);
  const [before, ...after] = mapReadToPageBlocks({ text, read });
  return {
    before,
    after,
    misnamedFiles: read.flatMap((block) => (block.kind === "misnamed" ? [block.file] : [])),
  };
};
