# direct-global-use

Direct reads of process globals and direct console use.

A locally supplied value with the same name passes. Reads of globals still report after an ambient declaration or a canonical Node import or require.

Edition 2 also covers unbound `alert`, `confirm`, and `prompt` calls, including calls on the unbound `window` global.

Edition 3 flags every `process` member, not only `env`, `argv`, `exit` and `on`.
