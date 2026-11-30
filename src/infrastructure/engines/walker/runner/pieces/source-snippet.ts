const MAX_LENGTH = 80;
const MAX_CRLF_SPAN = (MAX_LENGTH + 1) * 2;

const trimSnippet = (text: string): string =>
  text.length > MAX_LENGTH ? `${text.slice(0, MAX_LENGTH)}…` : text;

export const sourceSnippetOf = (text: string): string =>
  trimSnippet(text.replace(/\r?\n[ \t]*/g, " "));

export const compactSourceSnippetOf = (text: string): string =>
  trimSnippet(text.replace(/\s+/g, " "));

export const joinSnippetLines = (text: string): string => text.replace(/\r?\n/g, " ");

export const sourceSnippetAt = ({
  source,
  position,
}: {
  readonly source: string;
  readonly position: number;
}): string => trimSnippet(joinSnippetLines(source.slice(position, position + MAX_CRLF_SPAN)));
