// ESM version of ../app.js. Run with: node app.js
import { calculateSum, calculateMultiply } from "./calculate/index.js"; // extension + index.js are required
import data from "./data.json" with { type: "json" };                  // JSON needs an import attribute
import describe, { count, increment } from "./counter.js";             // default + named
import * as calc from "./calculate/index.js";                          // namespace import: all named exports as one object
import { readFile } from "node:fs/promises";                           // core module

const a = 10;
const b = 20;
calculateSum(a, b);
calculateMultiply(a, b);
calc.calculateSum(1, 2);

console.log(data.name, data.city);

// Live binding: `count` follows the exporting module's variable
console.log(count);      // 0
increment();
console.log(count);      // 1
console.log(describe()); // count is 1

// Top-level await and import.meta: ESM only
const text = await readFile(import.meta.dirname + "/data.json", "utf-8");
console.log(JSON.parse(text).city);
console.log(import.meta.filename);
