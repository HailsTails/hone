import { createDefaultInstallProofRequest } from "./default-install-proof-request.ts";
import { runInstallProof } from "./run-install-proof.ts";

await runInstallProof(createDefaultInstallProofRequest({ moduleUrl: import.meta.url }));
