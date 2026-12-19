import { describe, expect, it } from "vitest";
import { sameStateForNode, stateKeysOf } from "../../src/ui/stateDeps";

describe("stateDeps", () => {
  it("collects state keys from nested expressions once per node", () => {
    const node = {
      type: "table",
      rows: [
        {
          a: { op: "add", args: [{ state: "x" }, { state: "y" }] },
          b: { op: "if", args: [{ state: "flag" }, 1, 0] },
        },
      ],
    };
    expect([...stateKeysOf(node)].sort()).toEqual(["flag", "x", "y"]);
    expect(stateKeysOf(node)).toBe(stateKeysOf(node));
  });

  it("ignores unrelated state changes and detects used keys", () => {
    const node = { value: { state: "x" } };
    expect(sameStateForNode(node, { x: 1, y: 1 }, { x: 1, y: 2 })).toBe(true);
    expect(sameStateForNode(node, { x: 1 }, { x: 2 })).toBe(false);
  });
});
