type InputStream = Pick<typeof process.stdin, "setEncoding" | "toArray">;

export const readInputStream = async (input: InputStream): Promise<string> => {
  input.setEncoding("utf8");
  const chunks: readonly unknown[] = await input.toArray();
  return chunks.join("");
};

export const readStandardInput = (): Promise<string> => {
  const input = process.stdin;
  return input.isTTY
    ? Promise.reject(new Error("Run this check from the Git pre-push hook."))
    : readInputStream(input);
};
