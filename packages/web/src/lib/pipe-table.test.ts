import { describe, expect, it } from "vitest";
import { parsePipeTable, serializePipeTable } from "./pipe-table.js";

const sample = `| Name | Qty |
| :--- | --: |
| Tea | 2 |
| Milk | 1 |
`;

describe("parsePipeTable", () => {
  it("parses header, alignment, and body rows", () => {
    const t = parsePipeTable(sample);
    expect(t).not.toBeNull();
    expect(t!.header).toEqual(["Name", "Qty"]);
    expect(t!.aligns).toEqual(["left", "right"]);
    expect(t!.rows).toEqual([
      ["Tea", "2"],
      ["Milk", "1"],
    ]);
  });

  it("returns null for non-table text", () => {
    expect(parsePipeTable("just prose")).toBeNull();
  });

  it("returns null when the delimiter row does not match GFM rules", () => {
    expect(parsePipeTable("| H |\n| not-a-delim |\n| x |")).toBeNull();
  });

  it("returns null when delimiter columns do not match the header", () => {
    expect(parsePipeTable("| a | b |\n|---|\n| 1 | 2 |")).toBeNull();
  });

  it("parses centre alignment and pads short body rows", () => {
    const table = `| A | B |
| :---: | ---: |
| only-a |`;
    const parsed = parsePipeTable(table);
    expect(parsed).not.toBeNull();
    expect(parsed!.aligns).toEqual(["center", "right"]);
    expect(parsed!.rows).toEqual([["only-a", ""]]);
  });

  it("truncates body rows that have too many cells", () => {
    const table = `| H |
| --- |
| one | two | three |`;
    const parsed = parsePipeTable(table);
    expect(parsed).not.toBeNull();
    expect(parsed!.rows).toEqual([["one"]]);
  });
});

describe("serializePipeTable", () => {
  it("escapes pipe characters in cell text", () => {
    const md = serializePipeTable({
      header: ["Col"],
      aligns: ["left"],
      rows: [["a|b"]],
    });
    expect(md).toContain("a\\|b");
  });

  it("round-trips with parsePipeTable", () => {
    const t = parsePipeTable(sample)!;
    const out = serializePipeTable(t);
    const again = parsePipeTable(out);
    expect(again).not.toBeNull();
    expect(again!.header).toEqual(t.header);
    expect(again!.rows).toEqual(t.rows);
    expect(again!.aligns).toEqual(t.aligns);
  });
});
