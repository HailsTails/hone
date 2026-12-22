export type TextLines = { readonly lines: readonly string[]; readonly pending: string };

export const mapChunkToLines = (request: {
  readonly pending: string;
  readonly chunk: string;
}): TextLines => {
  const end = request.chunk.lastIndexOf("\n");
  return end === -1
    ? { lines: [], pending: `${request.pending}${request.chunk}` }
    : {
        lines: `${request.pending}${request.chunk.slice(0, end)}`.split("\n"),
        pending: request.chunk.slice(end + 1),
      };
};
