# unread-parameter

The signature demands a parameter or destructured field the unit never reads. Callers build and pass input that changes nothing.

Edition 1 leaves an unread parameter before a read one to the callers, since a callback's positions are often set by its caller. Edition 2 also finds it where the signature is the unit's own.
