import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { ProvinceExplorer } from "@/components/ProvinceExplorer";

const data: Record<string, number> = { TR100: 15000, TR310: 8000 };
const prevData: Record<string, number> = { TR100: 14000, TR310: 8200 };

function renderExplorer() {
  return render(
    <ProvinceExplorer data={data} prevData={prevData}>
      <table>
        <tbody>
          <tr data-name="İstanbul">
            <td>İstanbul</td>
          </tr>
          <tr data-name="İzmir">
            <td>İzmir</td>
          </tr>
          <tr data-name="Ankara">
            <td>Ankara</td>
          </tr>
        </tbody>
      </table>
    </ProvinceExplorer>
  );
}

describe("ProvinceExplorer", () => {
  it("renders the search box and keeps the server-rendered table children in the DOM", () => {
    renderExplorer();
    expect(screen.getByRole("searchbox", { name: "İl ara" })).toBeInTheDocument();
    expect(screen.getByText("İstanbul")).toBeInTheDocument();
    expect(screen.getByText("İzmir")).toBeInTheDocument();
  });

  it("lazy-loads TurkeyMap via next/dynamic", async () => {
    renderExplorer();
    await screen.findByText(/81 ilin son ay devir haritası/);
  });

  it("typing filters rows by data-name (tr-TR case-insensitive); clearing shows all rows again", () => {
    const { container } = renderExplorer();
    const input = screen.getByRole("searchbox", { name: "İl ara" });

    fireEvent.change(input, { target: { value: "ist" } });
    const istanbulRow = container.querySelector('tr[data-name="İstanbul"]')!;
    const izmirRow = container.querySelector('tr[data-name="İzmir"]')!;
    const ankaraRow = container.querySelector('tr[data-name="Ankara"]')!;
    expect(istanbulRow).not.toHaveClass("hidden");
    expect(izmirRow).toHaveClass("hidden");
    expect(ankaraRow).toHaveClass("hidden");

    fireEvent.change(input, { target: { value: "" } });
    expect(istanbulRow).not.toHaveClass("hidden");
    expect(izmirRow).not.toHaveClass("hidden");
    expect(ankaraRow).not.toHaveClass("hidden");
  });
});
