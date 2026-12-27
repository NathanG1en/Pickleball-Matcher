import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTypeScript,
  {
    // Layering (#232): src/lib is the domain and infrastructure layer. It must not
    // depend on routes, server actions or UI, which all depend on it.
    files: ["src/lib/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [{
          group: ["@/app/*", "@/components/*"],
          message: "src/lib must not import from src/app or src/components (#232). Move the code to the layer that uses it.",
        }],
      }],
    },
  },
  globalIgnores([".agents/**", ".next/**", ".next-test/**", ".next-audit/**", ".next-dev3000/**", ".next-goal-gate/**", ".open-next/**", ".worktrees/**", "coverage/**", "playwright-report/**", ".venv/**", "**/.venv/**", "site/**", ".cache/**"]),
]);
