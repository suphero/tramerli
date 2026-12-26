// @vitest-environment node
// app/layout.tsx'in `<html>` etiketini ve gövdesini (site JSON-LD'si, üst ve alt alan) Blood testine
// çevirir: React tarafı değişirse bu test, Blood geride kalırsa `blood test` kırılır. Yenilemek için:
// npx vitest run scripts/blood-shell.test.ts -u
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { SITE_NAME, SITE_URL } from "@/lib/site";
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
  const [, html, head, body] = /^(<html[^>]*>)<head>([^]*?)<\/head>(<body[^]*)$/.exec(page)!;
  // metadata'yı leaf.parity.test.tsx karşılaştırır; layout'a elle konan bir başlık öğesini Blood yazmaz.
  expect(head, "app/layout.tsx'ten gelen <head> öğesi blood/shell.blood'da yok").toBe("");
  const [open, close] = body.split("<main></main>");

  const src = `// scripts/blood-shell.test.ts üretir; elle düzenleme.

test "React ile eşit: sayfa iskeleti" {
    let out = std.bytes.Bytes.new()
    shell.open(mut out, shell.Head { title: "", description: "", path: "/", og_image: "" }, wire.Assets { css: [], js: [], ga_id: "" })
    let page = out.to_str()?
    // Blood sayfası yazı tipini CSS'ten alır; next/font sınıfı yoktur.
    assert page.starts_with(${str(`<!DOCTYPE html>${html.replace('class="font ', 'class="')}<head>`)})
    assert page.ends_with(${concat(open)})

    out.clear()
    shell.close(mut out)
    assert out.to_str()? == ${concat(close)}
}

test "lib/site.ts ile eşit: site adresi ve adı" {
    assert shell.SITE_URL == ${str(SITE_URL)}
    let out = std.bytes.Bytes.new()
    shell.open(mut out, shell.Head { title: "", description: "", path: "/x", og_image: "" }, wire.Assets { css: [], js: [], ga_id: "" })
    let page = out.to_str()?
    assert page.contains(${str(`<link rel="canonical" href="${SITE_URL}/x">`)})
    assert page.contains(${str(`<meta property="og:url" content="${SITE_URL}/x">`)})
    assert page.contains(${str(`<meta property="og:site_name" content="${SITE_NAME}">`)})
}
`;
  await expect(src).toMatchFileSnapshot("../blood/shell_golden_tests.blood");
});
