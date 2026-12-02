# Episode-05  Diving into the NodeJS github repo

# Understanding IIFE, Module Privacy, and `require` in Node.js

## Overview

This repository provides an in-depth look into Immediately Invoked Function Expressions (IIFE) in Node.js, how module variables and functions can be kept private, and the detailed mechanism of the `require` statement in Node.js.

## Immediately Invoked Function Expression (IIFE)

An Immediately Invoked Function Expression (IIFE) is a design pattern in JavaScript that executes a function immediately after its creation. It is often used to create a private scope and avoid polluting the global namespace. 

### Syntax

```javascript
(function() {
    // Code inside here is private
})();
```

### Parameters

IIFEs can accept parameters, allowing them to use values from the outer scope without exposing them:

```javascript
(function(param) {
    console.log(param);
})(5); // Logs 5
```

In this example, `param` is only accessible within the IIFE and does not affect the outer scope.

### Use in Node.js

In Node.js, IIFEs can be particularly useful for managing module scope and creating private variables and functions. Here are a few key points on how IIFEs are used in Node.js:

1. **Encapsulation**: IIFEs allow developers to encapsulate logic and variables within a module. This means that variables and functions defined inside the IIFE are not accessible from outside the module, helping to avoid potential conflicts and unintentional usage.

2. **Avoiding Globals**: By wrapping code in an IIFE, you prevent variables and functions from leaking into the global namespace. This is especially important in Node.js, where global scope pollution can lead to hard-to-debug issues.

3. **Creating Module-like Structures**: Although Node.js modules use CommonJS for encapsulation, IIFEs can still be useful for creating self-contained code blocks within modules or libraries.

### Example in Node.js

Here is an example demonstrating how an IIFE can be used to create private variables and functions within a Node.js module:

```javascript
// myModule.js
const myModule = (function() {
    const privateVariable = 'I am private';

    function privateFunction() {
        console.log('This is a private function');
    }

    return {
        publicFunction: function() {
            console.log('This is a public function');
            privateFunction(); // Accesses private function
        }
    };
})();

module.exports = myModule;
```

In this example:
- `privateVariable` and `privateFunction` are private to the IIFE and cannot be accessed from outside the module.
- `publicFunction` is exposed and accessible when the module is required elsewhere.

## Module Privacy in Node.js

In Node.js, each module has its own scope, which means that variables and functions defined in a module are private to that module by default. You can control what is exposed to other modules using the `module.exports` or `exports` object.

### Example

```javascript
// myModule.js
const privateVariable = 'I am private';

function privateFunction() {
    console.log('This is a private function');
}

module.exports = {
    publicFunction: function() {
        console.log('This is a public function');
    }
};
```

In this example:
- `privateVariable` and `privateFunction` are private to `myModule.js`.
- Only `publicFunction` is exposed and accessible when the module is required elsewhere.

## `require` Mechanism in Node.js

The `require` statement in Node.js is used to import modules. Here’s a detailed five-step mechanism of how `require` works:

1. **Resolve**: Node.js determines the full path of the module. It first checks if the module is a core module (like `fs` or `path`). If not, it looks in `node_modules` directories, and if the module is a file, it uses the provided path.

> [!WARNING]
> **Correction: the real resolution order**
>
> 1. **Core module?** `fs`, `path`, `node:http` and so on are returned immediately (they are also cached).
> 2. **Starts with `./`, `../` or `/`?** It is a **file path**. Node tries the exact name, then `.js`, `.json`, `.node`, then a folder's `package.json` `"main"` or `index.js`. It does **not** search `node_modules` for these.
> 3. **Otherwise** (a bare name like `express`), Node looks in `./node_modules`, then `../node_modules`, then each parent folder up to the root.


2. **Load**: Node.js reads the file content and loads it into memory. If the file is in JavaScript, it will be treated as a script.

3. **Wrap**: Node.js wraps the module code in a function to provide local scope. This function looks like:

    ```javascript
    (function (exports, require, module, __filename, __dirname) {
        // Module code
    });
    ```

4. **Compile**: Node.js compiles the module code to machine code or JavaScript code (if using a JavaScript file).

> [!WARNING]
> **Correction: steps 4–5 and the missing fifth step, caching**
>
> Node does not compile the module "to machine code or JavaScript". It hands the **wrapped source** to V8, which parses and runs it like any other JavaScript (see Chapter 08). The commonly taught five steps are:
>
> 1. **Resolve** the path
> 2. **Load** the file contents
> 3. **Wrap** the code in the module function (giving it `exports`, `require`, `module`, `__filename`, `__dirname`)
> 4. **Evaluate**: run the wrapper, which fills `module.exports`
> 5. **Cache** the result in `require.cache`
>
> **Caching is the important one.** The second `require('./myModule')` anywhere in your app does **not** run the file again; it returns the same `module.exports` object. That is why a module's top-level code (like a `console.log` or a DB connection) runs only once, and why two files that require the same module share its state.


5. **Execute**: The compiled code is executed within the context of the wrapped function. The module code is run, and `module.exports` is populated with the exported values.

### Example

```javascript
// index.js
const myModule = require('./myModule');

myModule.publicFunction(); // Logs: 'This is a public function'
```

In this example, `require('./myModule')` goes through the above five-step mechanism to load and execute `myModule.js`.

#### **`require()` flow, including the cache**

```mermaid
flowchart TD
    A["require('./myModule')"] --> B{"Already in<br/>require.cache?"}
    B -- "yes" --> Z["Return cached<br/>module.exports"]
    B -- "no" --> C["1. Resolve<br/>core? path? node_modules?"]
    C --> D["2. Load<br/>read file from disk"]
    D --> E["3. Wrap<br/>function (exports, require, module,<br/>__filename, __dirname)"]
    E --> F["4. Evaluate<br/>V8 runs the code,<br/>module.exports is filled"]
    F --> G["5. Cache<br/>store in require.cache"]
    G --> Z
```

<details>
<summary><b>Walkthrough:</b> What require() does, step by step</summary>

1. **Start: `require('./myModule')`.** Your code asks for a module. `require` is a normal function that Node passes into every CommonJS file.
2. **Cache check first.** Node looks in `require.cache`. If the module was loaded before, it returns the **same `module.exports` object** immediately, without reading or running the file again.
3. **1. Resolve.** For a new module, Node works out the absolute file path: core module → relative or absolute path (trying `.js`, `.json`, `.node`, `index.js`) → `node_modules` folders up the tree.
4. **2. Load.** The file's text is read from disk.
5. **3. Wrap.** Node wraps the code in a function `(exports, require, module, __filename, __dirname) => { ... }`. That's why variables in a module are **private**, and where those five "globals" come from.
6. **4. Evaluate.** V8 runs the wrapper function. Whatever your code puts on `module.exports` becomes the module's public value.
7. **5. Cache.** The module is stored in `require.cache`, then `module.exports` is returned. Any later `require` of the same file takes the shortcut from step 2, so **top-level code runs only once**.

</details>


## Conclusion

Understanding IIFE, module privacy, and the `require` mechanism is crucial for writing clean and maintainable code in Node.js. This repository aims to provide clarity on these concepts for better development practices.

- please star the Repository if you liked it and share with others:)
