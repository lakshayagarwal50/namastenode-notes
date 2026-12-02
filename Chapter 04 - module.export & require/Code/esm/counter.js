// Used by app.js to show live bindings
export let count = 0;

export function increment() {
    count++;
}

// One default export per file
export default function describe() {
    return `count is ${count}`;
}
