# Name ending ESLint piece

`piece.json` names the namespace and rule. The rule is ESLint's own `no-restricted-syntax`, which the piece reuses from the loaded toolchain, given one selector for each of the vocabulary's name endings. Each selector picks the names of callables by syntax alone, so the check needs no type information.
