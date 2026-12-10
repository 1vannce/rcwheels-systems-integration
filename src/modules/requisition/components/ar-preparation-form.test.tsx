import { isValidElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const hooks = vi.hoisted(() => ({
  useActionState: vi.fn(),
  useState: vi.fn(),
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return { ...actual, useActionState: hooks.useActionState, useState: hooks.useState };
});

import { ArPreparationForm, type ArLine } from "./ar-preparation-form";

type ElementNode = { props: Record<string, unknown> };

function findElement(node: unknown, predicate: (element: ElementNode) => boolean): ElementNode | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findElement(child, predicate);
      if (found) return found;
    }
    return null;
  }

  if (!isValidElement(node)) return null;

  const element = node as ElementNode;
  if (predicate(element)) return element;
  return findElement(element.props.children, predicate);
}

describe("ArPreparationForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hooks.useActionState.mockReturnValue([null, vi.fn()]);
  });

  it("uses the refreshed reservation quantity after a second reservation", () => {
    hooks.useState.mockReturnValueOnce([
      { 17: { maxQty: "2.000", value: "2" } },
      vi.fn(),
    ]);
    const line: ArLine = {
      requisitionLineId: 17,
      itemCode: "BP-1",
      itemName: "Brake pads",
      unit: "set",
      requestedQty: "4.000",
      unissuedQty: "4.000",
      reservedQty: "4.000",
      maxQty: "4.000",
    };

    const tree = ArPreparationForm({ requisitionId: 42, lines: [line] });
    const quantityInput = findElement(
      tree,
      (element) => element.props["aria-label"] === "Quantity to send for Brake pads",
    );

    expect(quantityInput?.props.value).toBe("4.000");
  });
});
