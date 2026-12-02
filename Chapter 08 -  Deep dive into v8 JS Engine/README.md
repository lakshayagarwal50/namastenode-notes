# V8 JavaScript Engine: Code Execution Phases
![V8 Engine Phases](./v8_phases.png)
## 1. Parsing Stage
- **Lexical Analysis:** V8 reads the JavaScript code and breaks it down into tokens, which are small chunks like keywords, operators, and identifiers.
- **Syntax Analysis:** The tokens are then arranged into a structure called an Abstract Syntax Tree (AST), which represents the code's structure and logic.

## 2. Ignition (Interpreter)
- **Bytecode Generation:** V8 converts the AST into bytecode, a simpler, intermediate form of the code that’s easier to run.
- **Execution:** The Ignition interpreter runs this bytecode directly, allowing the code to start executing quickly, but not yet fully optimized.

## 3. Profiling
- **Hotspot Detection:** As the code runs, V8 watches for parts of the code that are used a lot, called "hot" functions. It gathers data on these parts to decide if they should be optimized.

## 4. TurboFan (Optimizing Compiler)
- **Optimization:** For the frequently used "hot" code, V8 uses the TurboFan compiler to turn the bytecode into highly optimized machine code, making it run much faster.
- **Deoptimization:** If the assumptions used to optimize the code turn out to be wrong (like a variable type changing), V8 can revert the code back to a slower, but safer, execution mode.

> [!NOTE]
> **Update: modern V8 has more than two tiers**
>
> The Ignition → TurboFan picture is the classic one and still the right mental model. Since 2021–2023, V8 has also had two middle tiers:
>
> - **Sparkplug**: a very fast, non-optimizing compiler that turns bytecode into machine code almost for free
> - **Maglev**: a mid-level optimizing compiler, faster to compile than TurboFan but less aggressive
>
> Code climbs the tiers as it gets hotter: Ignition → Sparkplug → Maglev → TurboFan.


## 5. Garbage Collection
- **Memory Management:** V8 regularly cleans up memory by removing data that the program no longer needs, making sure that memory usage stays efficient.

> [!NOTE]
> **Clarification: garbage collection is not a step after execution**
>
> GC is listed as step 5, but it is not a stage the code passes through. It runs **alongside** your program the whole time. V8's collector ("Orinoco") is **generational**: new objects live in a small *young generation* that is cleaned very often and very quickly, and objects that survive move to the *old generation*, which is cleaned less often. Much of the work happens **incrementally and on background threads**, so pauses on the main thread stay short.


## 6. Final Execution
- **Execution:** The optimized code continues to run efficiently until the program finishes or until changes in the code require adjustments.


### Execution tiers, with deoptimization

```mermaid
flowchart LR
    S["Source code"] --> P["Parser<br/>tokens + AST"]
    P --> I["Ignition<br/>bytecode interpreter"]
    I -- "warm" --> SP["Sparkplug<br/>fast baseline code"]
    SP -- "hot" --> M["Maglev<br/>mid-tier optimizer"]
    M -- "very hot" --> T["TurboFan<br/>top-tier optimizer"]
    M -. "deoptimize" .-> I
    T -. "deoptimize" .-> I
    GC[("Garbage collector<br/>runs alongside")] -.- I
```

This step-by-step process ensures that JavaScript code is executed as quickly and efficiently as possible.
![V8 Engine](./v8_arc.png)
