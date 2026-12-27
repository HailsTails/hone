export type LintedMessage = {
  readonly ruleId: string | null;
  readonly messageId?: string;
  readonly line: number;
  readonly column: number;
  readonly endLine?: number;
  readonly endColumn?: number;
  readonly message: string;
  readonly fatal?: true;
};

export type LintedFile = {
  readonly filePath: string;
  readonly messages: readonly LintedMessage[];
};
