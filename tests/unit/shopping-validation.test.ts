import { describe, expect, it } from "vitest";
import {
  parseShoppingDetails,
  parseShoppingName,
} from "../../src/shared/shopping";

describe("shopping input", () => {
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
