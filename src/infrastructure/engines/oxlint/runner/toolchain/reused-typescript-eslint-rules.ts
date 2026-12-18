import typescriptEslintPlugin from "@typescript-eslint/eslint-plugin";

const naming = typescriptEslintPlugin.rules["naming-convention"];
const staticMembers = typescriptEslintPlugin.rules["no-extraneous-class"];
if (naming === undefined || staticMembers === undefined)
  throw new Error("Required typescript-eslint rules are missing");
export const reusedTypescriptEslintRules = {
  rules: Object.assign({}, typescriptEslintPlugin.rules, {
    "naming-convention": naming,
    "no-extraneous-class": staticMembers,
  }),
};
