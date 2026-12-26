import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Varsayılan prefetch, görünen her link için Worker'a ayrı bir istek gönderir. Karar yazılı olmalı:
    // prefetch={false}. Tıklama yine sayfa yenilenmeden geçer.
    // Marka ve araç sayfalarına <a> gider (components/page-links.test.tsx).
    rules: {
      "no-restricted-syntax": ["error", {
        selector: "JSXOpeningElement[name.name='Link']:not(:has(> JSXAttribute[name.name='prefetch']))",
        message: "<Link> prefetch kararını yazmalı; varsayılan karar prefetch={false}.",
      }, {
        selector: "JSXOpeningElement[name.name='Link'] > JSXAttribute[name.name='href'] TemplateLiteral[quasis.0.value.raw='/hesapla/'][expressions.length>1]",
        message: "Marka ve araç sayfaları <a> ile açılır: Blood, <Link>'in istediği RSC yanıtını vermez.",
      }],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Build/preview artifacts + wrangler-generated types.
    ".open-next/**",
    ".wrangler/**",
    "blood/dist/**",
    "worker-configuration.d.ts",
  ]),
]);

export default eslintConfig;
