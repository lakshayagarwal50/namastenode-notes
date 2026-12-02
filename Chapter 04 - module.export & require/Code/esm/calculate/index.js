// A "barrel" file: re-exports the folder's modules behind one door.
// Unlike require("./calculate"), ESM never loads index.js for you:
// importers must write "./calculate/index.js".
export { calculateSum } from "./sum.js";
export { calculateMultiply } from "./multiply.js";
