# Bound result asserted

- **Method:** Write the input out, bind what the act gives back to a name, then assert that name. A blank line sits between the act and the assertion. Inside a callback such as `waitFor`, bind there too.
- **You can tell because:** No `expect` is handed a call. Each test reads as input, act, assertion.
- **Industry name:** Arrange-Act-Assert (Wake); Four-Phase Test (Meszaros).
