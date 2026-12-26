import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // The 3D scene updates materials every frame, outside React's render, which is how three.js is meant to be used.
  { files: ["src/components/Scene.tsx"], rules: { "react-hooks/immutability": "off" } },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**", ".next-test/**",
    "out/**", "sdk/dist/**", "public/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
