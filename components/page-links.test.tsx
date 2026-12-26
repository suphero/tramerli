// Araç ve marka sayfalarını Blood da yanıtlayabilir: next/link'in tıklamada istediği RSC yanıtını veremez,
// tarayıcı sayfayı ikinci kez ister. Bu sayfalara geçiş bu yüzden sıradan bir sayfa yüklemesidir.
import { render, screen } from "@testing-library/react";
import type { ComponentProps, ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { AgeResultList } from "@/components/AgeResultList";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { BrandChips } from "@/components/BrowseByYear.client";
import { FinderResultList } from "@/components/FinderResultList";
import { YearSwitcher } from "@/components/YearSwitcher";

const brand = { code: 1, name: "Toyota", slug: "toyota" };
const model = { code: 2, name: "Corolla", slug: "corolla" };
const drop = { drop_amount: -1, drop_ratio: -0.1 };

vi.mock("next/link", () => ({
  default: ({ prefetch, ...props }: ComponentProps<"a"> & { prefetch?: boolean }) => <a data-next-link={String(prefetch)} {...props} />,
}));

describe("araç ve marka sayfasına giden linkler", () => {
  it.each<[string, ReactElement, RegExp, string]>([
    ["yılın markaları", <BrandChips key="0" year={2024} brands={[brand]} />, /Toyota/, "/hesapla/2024/toyota"],
    ["araç bulucu", <FinderResultList key="1" axis="reel" rows={[{
      year: 2021, brand, model, current_price: 1, nominal_change: 0, real_change: 0, start_price: 1, end_period: 202505, start_period: 202405,
    }]} />, /Corolla/, "/hesapla/2021/toyota/corolla"],
    ["yaşa göre modeller", <AgeResultList key="2" level="model" metric="oran" rows={[{ to_year: 2024, from_year: 2022, brand, model, price: 1, ...drop }]} />,
      /Corolla/, "/hesapla/2024/toyota/corolla"],
    ["yaşa göre markalar", <AgeResultList key="3" level="marka" metric="oran" rows={[{ brand, model_count: 3, max_to_year: 2024, ...drop }]} />,
      /Toyota/, "/hesapla/2024/toyota"],
    ["diğer yıllar", <YearSwitcher key="4" years={[2024, 2023]} current={2024} hrefForYear={(y) => `/hesapla/${y}/toyota`} />, /2023/, "/hesapla/2023/toyota"],
    ["marka kırıntısı", <Breadcrumbs key="5" items={[{ name: "Toyota", href: "/hesapla/2024/toyota" }, { name: "Corolla", href: "/hesapla/2024/toyota/corolla" }]} />,
      /Toyota/, "/hesapla/2024/toyota"],
  ])("%s sayfayı yükler", (_ad, element, name, href) => {
    render(element);
    expect(screen.getByRole("link", { name })).toHaveAttribute("href", href);
    expect(screen.getByRole("link", { name })).not.toHaveAttribute("data-next-link");
  });

  it.each(["/", "/hesapla", "/hesapla/2024", "/bul/x"])("%s kırıntısı sayfayı yenilemeden geçer", (href) => {
    render(<Breadcrumbs items={[{ name: "Üst", href }, { name: "Alt", href: "/alt" }]} />);
    expect(screen.getByRole("link", { name: "Üst" })).toHaveAttribute("data-next-link", "false");
  });
});
