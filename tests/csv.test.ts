import { test } from "node:test";
import assert from "node:assert/strict";
import { toCsv } from "@/lib/utils/csv";

test("formula prefixes are neutralised against CSV injection", () => {
  const csv = toCsv([["V", "v"]], ["=HYPERLINK(\"x\")", "+1", "-2", "@SUM(A1)", "\tx", "safe"].map((v) => ({ v })));
  assert.equal(csv, 'V\r\n"\'=HYPERLINK(""x"")"\r\n\'+1\r\n\'-2\r\n\'@SUM(A1)\r\n\'\tx\r\nsafe\r\n');
});

test("commas, quotes, newlines, nulls and objects are encoded", () => {
  const csv = toCsv([["A", "a"], ["B", "b"]], [{ a: 'x, "y"\nz', b: null }, { a: { k: 1 }, b: 3 }]);
  assert.equal(csv, 'A,B\r\n"x, ""y""\nz",\r\n"{""k"":1}",3\r\n');
});
