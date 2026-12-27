# Parameter reassignment ESLint piece

`piece.json` names the namespace and rule. The piece reuses ESLint's `no-param-reassign` with `props` off, so it flags reassignment of a parameter itself and leaves its fields to `write-into-a-parameter#parameter-mutation`.
