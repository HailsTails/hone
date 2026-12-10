# Repo scripts only

- **Method:** Every tool is a dev dependency, run by a `package.json` script. Nothing runs through `npx`, `dlx` or a fetch at run time. A standard open-source tool wins over a custom script.
- **You can tell because:** Every command in CI and the docs is a script name.
- **Industry name:** Twelve-Factor, Dependencies.
