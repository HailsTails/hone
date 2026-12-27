type InputStream = Pick<typeof process.stdin, "isTTY" | "setEncoding" | "toArray">;

export type StandardInput =
  | { readonly kind: "piped"; readonly text: string }
  | { readonly kind: "terminal" };

export const readInputStream = async (input: InputStream): Promise<StandardInput> => {
  if (input.isTTY) {
    return { kind: "terminal" };
  }
  input.setEncoding("utf8");
  const chunks: readonly unknown[] = await input.toArray();
  return { kind: "piped", text: chunks.join("") };
};

export const readStandardInput = (): Promise<StandardInput> => readInputStream(process.stdin);
