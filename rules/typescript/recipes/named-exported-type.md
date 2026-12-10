# Named, exported type

- **Method:** Declare and export a named type. Annotate the factory and its return with it. Never `ReturnType<typeof x>`.
- **You can tell because:** Every type a unit returns has its own name.
- **Industry name:** none; ours.
