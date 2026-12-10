# Inner layer imports outer

Our own wrapper of an HTTP client is an adapter too: business logic takes it as a port passed in, never by import.

Where inner code imports outer code only for a type, move the type inward.
