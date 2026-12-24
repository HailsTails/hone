import checks from "./hone.eslint.checks.mjs";
export default [...checks,
{
  name: "hone/answered/name-off-its-casing#naming-convention",
  files: [
    "src/infrastructure/engines/eslint/runner/pieces/eslint-plugin-schema.test.ts",
  ],
  rules: {
    "hone/name-off-its-casing#naming-convention": "off",
  },
},
{
  name: "hone/answered/tangled-function#nested-ternary",
  files: [
    "delivery/bound-result/bound-result.ts",
    "delivery/packaging/building/package-plan.ts",
    "delivery/packaging/type-declarations/typescript-declaration-port.ts",
    "src/application/upgrade/record-answers/record-answers.ts",
    "src/infrastructure/engines/named-piece.ts",
    "src/infrastructure/engines/walker/failure-shaped-as-success/empty-catch/empty-catch.ts",
    "src/infrastructure/engines/walker/floating-version/version-selector/version-selector.ts",
    "src/infrastructure/engines/walker/runner/observe-walker-file.ts",
    "src/infrastructure/engines/walker/tool-fetched-at-run-time/fetch-command/fetch-command.ts",
  ],
  rules: {
    "hone/tangled-function#nested-ternary": "off",
  },
},
{
  name: "hone/answered/tangled-function#nested-ternary, wide-input#unread-parameter",
  files: [
    "src/infrastructure/node/file-system/file-system-port.ts",
  ],
  rules: {
    "hone/tangled-function#nested-ternary": "off",
    "hone/wide-input#unread-parameter": "off",
  },
},
{
  name: "hone/answered/wide-input#unread-parameter",
  files: [
    "src/infrastructure/node/modules/module-loader-port.ts",
    "src/infrastructure/node/path-port.ts",
    "src/infrastructure/node/process/process-port.ts",
  ],
  rules: {
    "hone/wide-input#unread-parameter": "off",
  },
}];
