// @vitest-environment node
// app/layout.tsx'in gövdesini (site JSON-LD'si, üst ve alt alan) Blood testine çevirir: React
// tarafı değişirse bu test, Blood geride kalırsa `blood test` kırılır. Yenilemek için:
// npx vitest run scripts/blood-shell.test.ts -u
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { str } from "./blood-literal";

vi.mock("next/font/google", () => ({ IBM_Plex_Sans: () => ({ variable: "font" }) }));

/** Açılan etiket başına bir satır: işaretleme değişince fark okunur kalır. */
function concat(markup: string): string {
  const lines = markup.split(/(?=<[a-z])/).map((tag) => `        ${str(tag)},`);
  return ["std.text.join([", ...lines, `    ], "")`].join("\n");
}

it("Blood iskelet örneği app/layout.tsx ile günceldir", async () => {
  // GA betiklerini shell_tests.blood denetler.
  vi.stubEnv("NEXT_PUBLIC_GA_ID", "");
  const { default: RootLayout } = await import("@/app/layout");
  const page = renderToStaticMarkup(createElement(RootLayout, null, createElement("main")));
  const [open, close] = page.slice(page.indexOf("<body")).split("<main></main>");

  const src = `// scripts/blood-shell.test.ts üretir; elle düzenleme.

test "React ile eşit: sayfa iskeleti" {
    let out = std.bytes.Bytes.new()
    shell.open(mut out, shell.Head { title: "", description: "", path: "/", og_image: "" }, wire.Assets { css: [], js: [], ga_id: "" })
    assert out.to_str()?.ends_with(${concat(open)})

    out.clear()
    shell.close(mut out)
    assert out.to_str()? == ${concat(close)}
}
`;
  await expect(src).toMatchFileSnapshot("../blood/shell_golden_tests.blood");
});
