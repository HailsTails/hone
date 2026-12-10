# Closure factory

- **Method:** Settings and changing state live in a factory, `createX({ settings })`. It returns an object of functions that close over private bindings. We author no `class`. A library's class is built only in its adapter.
- **You can tell because:** No `class` keyword in our code. No unit reads `this`.
- **Industry name:** Private Members (Crockford).
