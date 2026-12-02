// Top-level code runs once, the first time any file imports this module
console.log("Reached at the sum module");

const secret = "private: not exported, so no other file can see it";

// Named export, written inline
export function calculateSum(a, b) {
    const sum = a + b;
    console.log(sum);
}
