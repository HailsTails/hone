const LINE_TERMINATOR = /\r\n|[\n\r\u2028\u2029]/u;

export const mapSourceToLines = (source: string): readonly string[] =>
  source.split(LINE_TERMINATOR);
