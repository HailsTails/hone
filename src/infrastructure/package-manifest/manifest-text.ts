export type WrittenManifest = {
  readonly private: true;
  readonly type: "commonjs" | "module";
  readonly packageManager: string;
  readonly scripts: Readonly<Record<string, string>>;
  readonly devDependencies: Readonly<Record<string, string>>;
};

const INDENT_SPACES = 2;

export const mapManifestToText = (request: { readonly manifest: WrittenManifest }): string =>
  `${JSON.stringify(request.manifest, null, INDENT_SPACES)}\n`;
