import type { EslintModule } from "./eslint-instance.ts";

export const loadInstalledEslint = (): Promise<EslintModule> => import("eslint");
