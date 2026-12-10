# Ports in the argument

- **Method:** The unit takes its ports in its one argument object, or from the factory that built it. The test passes stubs the same way. No `vi.mock`, no global stub, no `process.env` set in a test.
- **You can tell because:** The test imports only the unit and its types. Nothing is patched.
- **Industry name:** dependency injection; constructor injection (Fowler); Pure DI (Seemann).
