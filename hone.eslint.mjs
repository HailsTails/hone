import checks from "./hone.eslint.checks.mjs";
export default [...checks,
{
  name: "hone/answered/wide-input#unread-parameter",
  files: [
    "src/infrastructure/node/file-system/file-system-port.ts",
    "src/infrastructure/node/modules/module-loader-port.ts",
    "src/infrastructure/node/path-port.ts",
    "src/infrastructure/node/process/process-port.ts",
  ],
  rules: {
    "hone/wide-input#unread-parameter": "off",
  },
}];
