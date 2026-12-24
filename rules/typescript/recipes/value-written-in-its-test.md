# Value written in its test

- **Method:** A value only one test uses is written in that test, in its arrange. A module constant holds only a value several tests share.
- **You can tell because:** Every module constant in a test file is read by more than one test, an `it.each` table or a hook.
- **Industry name:** In-line Setup (Meszaros).
