import { describe, expect, it } from "vitest";
import {
  parseShoppingDetails,
  parseShoppingName,
  isShoppingSnapshot,
} from "../../src/shared/shopping";

describe("shopping input", () => {
  it("accepts only digits in new quantities while preserving legacy snapshots", () => {
    expect(
      parseShoppingDetails({ name: "Pan", quantity: " 12 " }).quantity,
    ).toBe("12");
    for (const quantity of ["2kg", "1.5", "-1", "1 2"]) {
      expect(() => parseShoppingDetails({ name: "Pan", quantity })).toThrow();
    }
    expect(
      isShoppingSnapshot({
        revision: 1,
        collections: [
          {
            id: "list",
            kind: "list",
            name: "Mercado",
            nameVersion: 1,
            version: 1,
            items: [
              {
                id: "item",
                name: "Pan",
                quantity: "media bolsa",
                measure: null,
                customMeasure: null,
                note: null,
                checked: false,
                detailVersion: 1,
              },
            ],
          },
        ],
      }),
    ).toBe(true);
  });
  it("trims names and rejects blanks", () => {
    expect(parseShoppingName("  Mercado  ")).toBe("Mercado");
    expect(() => parseShoppingName("  ")).toThrow();
  });
  it("normalizes optional details and requires a custom measure for Otro", () => {
    expect(
      parseShoppingDetails({
        name: " Pan ",
        quantity: " ",
        measure: "Litros",
        customMeasure: "unused",
        note: " nota ",
      }),
    ).toEqual({
      name: "Pan",
      quantity: null,
      measure: "Litros",
      customMeasure: null,
      note: "nota",
    });
    expect(() =>
      parseShoppingDetails({
        name: "Pan",
        measure: "Otro",
        customMeasure: " ",
      }),
    ).toThrow();
    expect(
      parseShoppingDetails({
        name: "Pan",
        measure: "Otro",
        customMeasure: " bolsa ",
      }).customMeasure,
    ).toBe("bolsa");
    expect(() =>
      parseShoppingDetails({ name: "Pan", measure: "invalid" }),
    ).toThrow();
    expect(() =>
      parseShoppingDetails({ name: "Pan", unknown: true }),
    ).toThrow();
  });
});
