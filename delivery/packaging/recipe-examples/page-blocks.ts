export type PageBlocks = {
  readonly before: string | undefined;
  readonly after: readonly string[];
};

const TYPESCRIPT_BLOCK = /^```ts\n([\s\S]*?)^```$/gm;

export const mapPageToBlocks = (request: { readonly text: string }): PageBlocks => {
  const [before, ...after] = [
    ...request.text.replaceAll("\r\n", "\n").matchAll(TYPESCRIPT_BLOCK),
  ].flatMap(([, source]) => source ?? []);
  return { before, after };
};
