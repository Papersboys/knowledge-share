import js from "@eslint/js";

export default [
  js.configs.recommended,
  {
    files: ["**/*.{js,mjs,cjs}"],
    linterOptions: { noInlineConfig: true },
    rules: {
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",
      "no-restricted-properties": ["error",
        ...["innerHTML", "outerHTML", "insertAdjacentHTML"].map(property => ({
          property, message: "Use textContent or createElement for untrusted data."
        })),
        { object: "document", property: "write" }
      ]
    }
  },
  {
    files: ["examples/**/*.js"],
    languageOptions: { sourceType: "script", globals: { document: "readonly" } }
  }
];
