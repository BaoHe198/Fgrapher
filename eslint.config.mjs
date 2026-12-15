import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Worktrees created for the local AI worker (docs/ops/local-ai-worker.md)
    // live inside the repo, so each one is a second full checkout — complete
    // with its own .next build output. The ignores above are anchored at this
    // config's directory and so do not reach into them, which meant a single
    // worktree turned `pnpm lint` into ~1,300 files of noise and buried the
    // handful of findings that are actually about this checkout.
    ".worktrees/**",
    // Same for the worktrees Claude Code's own subagents check out.
    ".claude/worktrees/**",
    // Claude Design sync (.design-sync/NOTES.md): its previews import the
    // bundle by package name and its staged converter is third-party code.
    ".design-sync/**",
    ".ds-sync/**",
    "ds-bundle/**",
    // Claude Design exports kept as reference (bundles, vendored React,
    // template scripts): generated code, never imported by the app.
    "docs/design-reference/**",
    // Third-party map library copied as-is.
    "public/vendor/**",
  ]),
]);

export default eslintConfig;
