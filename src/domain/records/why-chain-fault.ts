type WhyFault =
  | { readonly kind: "question-missing"; readonly position: number }
  | { readonly kind: "answer-missing"; readonly position: number }
  | { readonly kind: "evidence-missing"; readonly position: number }
  | { readonly kind: "evidence-unlocated"; readonly position: number };

type ChainPartFault =
  | { readonly kind: "whys-not-five" }
  | { readonly kind: "root-cause-missing" }
  | { readonly kind: "root-cause-restates-the-exception" }
  | { readonly kind: "root-evidence-missing" }
  | { readonly kind: "root-evidence-unlocated" }
  | { readonly kind: "readback-missing" }
  | { readonly kind: "owner-missing" };

export type CausalFault =
  | { readonly kind: "symptom-unnamed" }
  | { readonly kind: "answer-restated"; readonly position: number }
  | {
      readonly kind: "cause-not-asked-about";
      readonly position: number;
      readonly cause: readonly string[];
    }
  | { readonly kind: "root-cause-unlinked"; readonly cause: readonly string[] }
  | { readonly kind: "readback-without-therefore" }
  | { readonly kind: "readback-root-unnamed"; readonly root: readonly string[] }
  | { readonly kind: "readback-symptom-unnamed"; readonly symptom: readonly string[] };

export type WhyChainFault = WhyFault | ChainPartFault | CausalFault;
