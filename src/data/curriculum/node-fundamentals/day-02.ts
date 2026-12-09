import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    'Distinguish CommonJS (require / module.exports) from ES modules (import / export) in syntax, loading model, caching and semantics.',
    'Decide how Node chooses a module system: package.json "type", .mjs / .cjs extensions and what the default is.',
    'Reproduce __dirname and __filename in ES modules using import.meta, and use top-level await safely.',
    'Explain module caching and live bindings, and predict the output of programs that share state through modules.',
    'Interoperate between the two systems (import of CJS, dynamic import() from CJS, require(esm), createRequire) and know the limits.',
    'Read and write a package.json: name, version, type, scripts, dependencies vs devDependencies, engines, semver ranges and the lockfile.',
    'Use the "exports" field to define a package boundary and explain why deep imports into node_modules break when it is set.',
    'Use the node: prefix for built-ins and manage packages with npm install, npm ci and npx.',
  ],
  sections: [
    {
      id: 'why-two-systems',
      title: 'Why Node has two module systems',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'When Node was created in 2009 JavaScript had no module system at all. Node adopted CommonJS (CJS): synchronous require() calls that read a file, run it, and return whatever it assigned to module.exports. Years later the language standardized ES modules (ESM) with static import and export statements. Browsers adopted ESM natively; Node had to add it without breaking millions of existing packages, so both systems now coexist.',
        },
        {
          kind: 'paragraph',
          text:
            'As a frontend developer you have written ESM for years (import React from "react"), usually processed by a bundler that quietly papers over differences. In Node there is no bundler by default, so the rules are explicit and sometimes surprising: file extensions are mandatory in relative imports, __dirname does not exist in ESM, and the same .js file can be CJS or ESM depending on a field in the nearest package.json.',
        },
        {
          kind: 'list',
          items: [
            'CommonJS: synchronous, dynamic. require() is an ordinary function call, so it can appear inside if-statements and take computed paths. Modules are evaluated on first require and cached. Exports are values copied at the time of assignment.',
            'ES modules: asynchronous loading, static structure. import and export are declarations the engine analyses before running any code, which enables tree shaking and early errors for missing exports. Exports are live bindings (a read-only view of the exporting module\'s variable).',
            'Both are fully supported in current Node LTS. New code should default to ESM; you will still meet CJS in older libraries, config files (jest.config.js, .eslintrc.cjs) and tutorials.',
          ],
        },
      ],
    },
    {
      id: 'commonjs-internals',
      title: 'CommonJS internals: wrapper, cache and exports',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'A CommonJS file is not run as a bare script. Node wraps its source in a function, conceptually function (exports, require, module, __filename, __dirname) { ...your code... }. That is why top-level variables are not global (they are function-local), why return is legal at the top of a CJS file, and why require, module, __filename and __dirname look like globals but are really parameters injected into every module.',
        },
        {
          kind: 'list',
          items: [
            'Resolution: require("./x") resolves relative to the current file (trying .js, .json, .node and index.js in a directory). require("pkg") walks up node_modules directories until it finds the package.',
            'Cache: the result is stored in require.cache keyed by the resolved absolute filename. A second require of the same file returns the same object without running the file again. This makes modules natural singletons (a database pool, a logger).',
            'exports vs module.exports: exports is initially just a reference to module.exports. Adding properties (exports.a = 1) mutates the shared object. Reassigning exports (exports = {...}) only rebinds the local variable and exports nothing. Reassigning module.exports replaces what require returns.',
            'Circular dependencies: if a requires b and b requires a, b receives the partially filled exports of a at that moment. This produces undefined values that are hard to trace. Break cycles by extracting shared code into a third module.',
            'Values are copies: if a module exports a primitive number and later changes its own variable, importers do not see the change unless it is exposed via a function or object.',
          ],
        },
        {
          kind: 'code',
          example: {
            title: 'Module cache makes modules singletons (counter.cjs + main.cjs)',
            language: 'javascript',
            code: `// counter.cjs
let count = 0;
module.exports = {
  increment() {
    count += 1;
    return count;
  },
};

// main.cjs
const a = require('./counter.cjs');
const b = require('./counter.cjs');
console.log(a === b);          // same cached object
console.log(a.increment());
console.log(b.increment());    // shares the same private "count"
console.log(typeof require, typeof module, typeof exports);

// Run:  node main.cjs`,
            expectedOutput: `true
1
2
function object object`,
          },
        },
        {
          kind: 'paragraph',
          text:
            'Backend relevance: because of the cache, a file that creates a database pool at its top level and exports it effectively gives every importer the same pool. That is convenient, but it also means importing the module has side effects, which complicates testing. Prefer exporting a factory function (createPool(config)) and call it once at your application\'s composition root.',
        },
      ],
    },
    {
      id: 'esm-syntax',
      title: 'ES modules in Node: syntax, live bindings and extensions',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'In ESM you write export const x, export function f, export default value, and on the consuming side import { x } from "./file.js", import def from "./file.js" or import * as ns from "./file.js". Node loads ESM in phases: it parses the whole module graph, links the imports and exports, and only then evaluates modules in dependency order. Because linking happens before evaluation, a typo in a named import is reported as a SyntaxError before any of your code runs.',
        },
        {
          kind: 'list',
          items: [
            'Relative imports need the full file extension: import { x } from "./util.js". Node does not guess extensions or index files in ESM the way bundlers and CJS do. In TypeScript projects that compile to JS write "./util.js" in the import even though the source is util.ts (with moduleResolution NodeNext). When running .ts files directly with type stripping, import "./util.ts".',
            'Imports are hoisted and evaluated first. Imported bindings are read-only: assigning to one throws a TypeError, but if the exporting module changes its variable, the importer sees the new value (a live binding).',
            'ESM is always in strict mode. this at the top level is undefined, not module.exports.',
            'Top-level await is allowed. A module that awaits delays evaluation of every module that imports it, so use it for startup work (loading config, connecting to a DB) not for slow optional work.',
            'import() (dynamic import) works in both systems and returns a Promise of the module namespace. Use it for lazy loading or to load ESM from CJS.',
            'No require, module, exports, __filename or __dirname. Use import.meta.url, import.meta.filename and import.meta.dirname (Node 20.11+/21.2+) instead.',
          ],
        },
        {
          kind: 'code',
          example: {
            title: 'Live bindings and read-only imports (state.mjs + main.mjs)',
            language: 'javascript',
            code: `// state.mjs
export let count = 0;
export function increment() {
  count += 1;
}
export default 'state-module';

// main.mjs
import label, { count, increment } from './state.mjs';

console.log(label, count);
increment();
console.log(count); // the importer sees the updated value
try {
  count = 5; // imports are read-only
} catch (e) {
  console.log(e.name + ': ' + e.message);
}
console.log(typeof require); // no CommonJS wrapper variables in ESM

// Run:  node main.mjs`,
            expectedOutput: `state-module 0
1
TypeError: Assignment to constant variable.
undefined`,
          },
        },
        {
          kind: 'paragraph',
          text:
            'Compare with React: when you import { useState } from "react" you are importing a binding, and if you reassign it your bundler or linter yells. The Node runtime enforces the same rule at runtime. Live bindings are rarely used deliberately, but knowing they exist explains why circular ESM imports sometimes work where CJS ones return undefined.',
        },
      ],
    },
    {
      id: 'choosing-system',
      title: 'How Node decides which system a file uses',
      blocks: [
        {
          kind: 'list',
          items: [
            '.mjs is always ESM. .cjs is always CommonJS. This is the unambiguous option for single files.',
            'For .js files, the nearest package.json can explicitly select ESM ("type": "module") or CommonJS ("type": "commonjs"). Node applies the same module-system rules to .ts when running it natively.',
            'With no controlling type field, application .js files are ambiguous. Syntax detection is on by default in Node 22.7+ and 20.19+: static import or export selects ESM; plain CommonJS stays CommonJS. Set "type" explicitly so readers and tools need not infer it.',
            'The check is per-package, not per-folder tree: a nested package.json with its own "type" overrides the parent for the files below it. Mixed repositories (ESM app with a few .cjs config files) are normal.',
            'Entry points for tools: many tools that load a config file (older ESLint, Jest, Prettier, PM2) expect .cjs when your project is "type": "module".',
          ],
        },
        {
          kind: 'paragraph',
          text:
            'Recommended starting point for a new backend service: "type": "module" in package.json, TypeScript with "module": "NodeNext" and "moduleResolution": "NodeNext", explicit .js extensions in relative imports, and node: prefixes for built-ins. This matches how Node actually resolves files, so the compiler catches mistakes before runtime.',
        },
        {
          kind: 'code',
          example: {
            title: 'Rebuilding __dirname in ESM (info.ts)',
            language: 'typescript',
            code: `import { fileURLToPath } from 'node:url';
import path from 'node:path';

const file: string = fileURLToPath(import.meta.url);
const dir: string = path.dirname(file);

console.log(path.basename(file));
console.log(path.basename(dir));
// Node 20.11+/21.2+ provide the same values directly:
console.log(import.meta.dirname === dir, import.meta.filename === file);

// Layout:  project/src/info.ts      Run:  node info.ts   (or tsx info.ts)`,
            expectedOutput: `info.ts
src
true true`,
          },
        },
        {
          kind: 'paragraph',
          text:
            'import.meta.url is a file URL string such as file:///app/src/info.js, not a path. Never slice it by hand; on Windows the drive letters and percent-encoding make that wrong. Use fileURLToPath (or import.meta.filename). This matters as soon as you read a template, SQL file or migration relative to the source file.',
        },
      ],
    },
    {
      id: 'interop',
      title: 'Interoperability between CommonJS and ESM',
      blocks: [
        {
          kind: 'list',
          items: [
            'ESM can import CommonJS: import pkg from "cjs-package" always works and gives module.exports as the default. Named imports from CJS work only when Node can statically detect the export names (often it can, but not always), so default-import then destructure when in doubt.',
            'CommonJS cannot use static import, but it can call await import("esm-package") (returns a Promise). From Node 22.12 / 20.19 require() can also load ES modules without a flag, but only when the entire dependency graph of that module is synchronous (no top-level await in it or anything it imports; otherwise you get ERR_REQUIRE_ASYNC_MODULE). The returned value is normally the module namespace object, so a package\'s default export is typically reached as require("pkg").default unless the module opts in with a "module.exports" export. Earlier releases threw ERR_REQUIRE_ESM unless the experimental flag --experimental-require-module (22.0 and later) was enabled. Contrast the two ways in: await import() works from any async CJS function and handles top-level await, while require() is synchronous and works only on a synchronous graph. Check your runtime version before relying on it.',
            'Inside ESM you can still get a require function when you must load a CJS-only API or JSON: import { createRequire } from "node:module"; const require = createRequire(import.meta.url).',
            'JSON: ESM requires an import attribute: import data from "./data.json" with { type: "json" }. In CJS, require("./data.json") parses it for you. For large or user-supplied JSON prefer readFile + JSON.parse.',
            'A library author who ships both formats (dual package) must be careful: if both copies get loaded the library state is duplicated (two "singletons"). Prefer shipping ESM only, or CJS wrappers around one ESM implementation.',
          ],
        },
        {
          kind: 'paragraph',
          text:
            'The practical consequence: when a package publishes ESM only and your app is CJS (common in older NestJS or Express codebases) you either convert the app to ESM, use dynamic import(), or rely on require(esm). Knowing these three options turns a confusing ERR_REQUIRE_ESM into a ten-minute fix.',
        },
      ],
    },
    {
      id: 'package-json',
      title: 'package.json, dependencies and semver',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'package.json is the manifest of a package: the identity (name, version), the module type, how to run and build it (scripts), and what it depends on. Even an application you never publish is a package. The lockfile (package-lock.json for npm) records the exact resolved version and integrity hash of every transitive dependency; it is what makes installs reproducible.',
        },
        {
          kind: 'list',
          items: [
            'dependencies: needed at runtime in production (express, pg, zod). devDependencies: build and test tools (typescript, vitest, eslint, @types/*). npm install --omit=dev (or NODE_ENV=production npm ci) skips devDependencies, which keeps production images smaller and reduces attack surface.',
            'Semver ranges: "^1.4.2" accepts any 1.x.y at or above 1.4.2 (minor and patch updates); "~1.4.2" accepts only patch updates 1.4.x; "1.4.2" is exact. For 0.x versions the caret is stricter: ^0.4.2 means >=0.4.2 <0.5.0 because 0.x releases may break in any minor.',
            'npm install adds or updates packages and may rewrite the lockfile. npm ci installs exactly what the lockfile says, deletes node_modules first and fails if package.json and the lockfile disagree: use it in CI and Docker builds.',
            'scripts: "start", "test", "build" and a few others can be run as npm start / npm test; custom scripts need npm run <name>. Scripts can run binaries from node_modules/.bin without a global install; npx runs a package binary once without adding it to the project.',
            'engines: documents (and with engine-strict, enforces) the Node version range you have tested. Pick one compatible with the scripts: the "dev" script below runs a .ts file directly, which needs Node 22.18 or later without a flag, hence ^22.18.0. It is a range, not a pin: pin the actual patch in .nvmrc, your version manager or CI.',
            'Lifecycle and security: install scripts of dependencies run arbitrary code. Review new dependencies, commit the lockfile, and run npm audit as one signal among others.',
          ],
        },
        {
          kind: 'code',
          example: {
            title: 'A minimal backend package.json',
            language: 'json',
            code: `{
  "name": "orders-api",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "engines": { "node": "^22.18.0" },
  "scripts": {
    "dev": "node --watch --env-file=.env src/server.ts",
    "build": "tsc",
    "start": "node dist/server.js",
    "test": "node --test"
  },
  "dependencies": {
    "zod": "^3.23.8"
  },
  "devDependencies": {
    "@types/node": "^22.0.0",
    "typescript": "^5.6.0"
  }
}`,
            expectedOutput: `This file produces no output. Effects: npm run dev restarts the server on change; npm start runs the compiled output; "private": true prevents accidental npm publish; "type": "module" makes every .js file in the package ESM.`,
          },
        },
        {
          kind: 'paragraph',
          text:
            'The node: prefix (import fs from "node:fs") marks a specifier as a built-in module. It removes ambiguity with a same-named package from npm, makes built-ins obvious when reading imports, and some modules (node:test, node:sqlite) are only available with the prefix. Use it consistently.',
        },
      ],
    },
    {
      id: 'package-boundaries',
      title: 'Package boundaries: the "exports" field',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'Before "exports", any file in a package could be imported by path (require("lodash/internal/thing")), so authors could never safely refactor. The "exports" field defines the public API: only the listed subpaths can be imported; everything else throws ERR_PACKAGE_PATH_NOT_EXPORTED. It can also provide conditional exports so the same specifier resolves to different files for import vs require, node vs browser, or types.',
        },
        {
          kind: 'code',
          example: {
            title: 'Public API versus private files (node_modules/tiny)',
            language: 'javascript',
            code: `// File tree to create (a hand-made package for the demo):
//   use-tiny.mjs
//   node_modules/tiny/package.json
//   node_modules/tiny/lib/index.js
//   node_modules/tiny/lib/util.js
//   node_modules/tiny/internal/secret.js      (any content; it is deliberately not exported)
//
// node_modules/tiny/package.json
// { "name": "tiny", "type": "module",
//   "exports": { ".": "./lib/index.js", "./util": "./lib/util.js" } }
//
// node_modules/tiny/lib/index.js
//   export const hello = () => 'hello from tiny';
//
// node_modules/tiny/lib/util.js
//   export const double = (n) => n * 2;

// use-tiny.mjs
import { hello } from 'tiny';          // resolved through exports["."]
import { double } from 'tiny/util';    // resolved through exports["./util"]
console.log(hello(), double(21));

try {
  await import('tiny/internal/secret.js'); // exists on disk, but not exported
} catch (e) {
  console.log(e.code);
}

// Run:  node use-tiny.mjs`,
            expectedOutput: `hello from tiny 42
ERR_PACKAGE_PATH_NOT_EXPORTED`,
          },
        },
        {
          kind: 'list',
          items: [
            'Your own application can use the same idea at a smaller scale: in a monorepo, each internal package (packages/domain, packages/db) exposes an exports map or a single index.ts, and other packages import only that entry. Boundaries are enforced by tooling instead of convention.',
            'Subpath imports (the "imports" field with keys starting with #, for example "#db/*") give you in-package aliases that Node resolves natively, replacing deep relative paths like ../../../db.',
            'When a dependency fails with "Package subpath ... is not defined by exports", the fix is to import from a documented entry point, upgrade the package, or request the export. Do not patch around it with file-system paths into node_modules.',
          ],
        },
      ],
    },
    {
      id: 'real-world-modules',
      title: 'Real-world patterns and pitfalls',
      blocks: [
        {
          kind: 'list',
          items: [
            'Composition root: one entry file (server.ts) imports modules, creates configuration, the DB pool and services, and wires them. Other modules export functions and classes but do not create connections as import side effects.',
            'Singleton by cache: a logger or config module is initialized once because of module caching, but test isolation can require resetting it. In Vitest/Jest the module registry can be reset; in Node\'s test runner, prefer dependency injection.',
            'Startup cost: heavy modules loaded at the top of a serverless handler increase cold-start time. Lazy import() rarely used code paths (PDF generation, image processing).',
            'Dev vs prod boundaries: scripts with --env-file for local, real environment variables in production. Keep .env in .gitignore, commit .env.example.',
            'Supply-chain hygiene: keep a small dependency tree; prefer built-ins (fetch, node:test, node:util parseArgs, node:crypto randomUUID) over a package when they suffice.',
          ],
        },
        {
          kind: 'paragraph',
          text:
            'A mental model to carry forward: modules are the unit of reuse, packages are the unit of distribution, and the "exports" map is the contract between them. Day 12 and Day 13 build on this when separating Express handlers from services and when NestJS modules formalize the same boundary idea.',
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-02-ex1',
      prompt:
        'A CommonJS file contains: exports = { add: (a, b) => a + b }; Another file does require("./math.js").add(1, 2) and gets "TypeError: require(...).add is not a function". Explain the bug and give two fixes.',
      solution: {
        explanation:
          'exports is just a local variable initially pointing at module.exports. Reassigning it points the local variable at a new object but module.exports, which is what require returns, is still the original empty object. Fix 1: assign to module.exports directly. Fix 2: mutate instead of reassigning (exports.add = ...). Remember that require always returns module.exports, never the exports variable.',
        example: {
          title: 'Two correct versions',
          language: 'javascript',
          code: `// math.js (fix 1)
module.exports = { add: (a, b) => a + b };

// math2.js (fix 2)
exports.add = (a, b) => a + b;

// main.js
console.log(require('./math.js').add(1, 2));
console.log(require('./math2.js').add(3, 4));`,
          expectedOutput: `3
7`,
        },
      },
    },
    {
      id: 'day-02-ex2',
      prompt:
        'Convert the following CommonJS snippet to ESM that works on Node without a bundler, reading data.txt next to the script: const fs = require("fs"); const path = require("path"); const text = fs.readFileSync(path.join(__dirname, "data.txt"), "utf8"); console.log(text.length);',
      solution: {
        explanation:
          'Replace require with import declarations (using the node: prefix), rebuild __dirname from import.meta, and rename the file to .mjs or set "type": "module". In Node 20.11+ import.meta.dirname is the simplest replacement; use fileURLToPath(import.meta.url) with path.dirname for older versions. Because ESM supports top-level await you could also use readFile from node:fs/promises instead of readFileSync, which avoids blocking the event loop (the sync version is acceptable only during startup).',
        example: {
          title: 'ESM version',
          language: 'typescript',
          code: `import { readFile } from 'node:fs/promises';
import path from 'node:path';

const file = path.join(import.meta.dirname, 'data.txt');
const text = await readFile(file, 'utf8');
console.log(text.length);

// if data.txt contains the 5 characters "hello", this prints 5`,
          expectedOutput: `5`,
        },
      },
    },
    {
      id: 'day-02-ex3',
      prompt:
        'You install a package and your ESM app fails with ERR_PACKAGE_PATH_NOT_EXPORTED for "some-lib/dist/internal/helper.js". Explain what the error means and list the ordered steps you would take.',
      solution: {
        explanation:
          'The package declares an "exports" map and that subpath is not part of its public API, so Node refuses to resolve it even though the file exists. Steps: (1) read the package docs and package.json exports to find the supported entry point that provides the feature; (2) if you only need functionality, import the documented entry (maybe a named export or a subpath such as some-lib/helpers); (3) if no public API exists, check for a newer version or open an issue; (4) as a last resort, vendor or copy the needed logic with its license, or use patch-package with awareness that you now own the maintenance. Avoid reading the file from node_modules by absolute path, which breaks on hoisting changes, bundling and package manager layouts such as pnpm.',
      },
    },
    {
      id: 'day-02-ex4',
      prompt:
        'Predict the output: file a.mjs has "export let n = 1; export function inc() { n++; }", file b.mjs has "import { n, inc } from \'./a.mjs\'; const copy = n; inc(); console.log(n, copy);". Then explain what would differ if a.cjs exported n with module.exports = { n, inc } and b.cjs destructured it.',
      solution: {
        explanation:
          'In ESM, n is a live binding, so after inc() the importer reads 2, while copy captured the earlier value 1: output "2 1". In CJS, module.exports = { n, inc } copies the value of n (1) into the exported object at assignment time. inc() would increment the module\'s private variable but the exported property n stays 1, so the importer prints 1 1. To expose a changing value in CJS you must export a getter function (getN()) or define a property getter with Object.defineProperty.',
        example: {
          title: 'The CJS workaround with a getter',
          language: 'javascript',
          code: `// a.cjs
let n = 1;
module.exports = {
  inc() { n++; },
  get n() { return n; },
};

// b.cjs
const a = require('./a.cjs');
a.inc();
console.log(a.n);`,
          expectedOutput: `2`,
        },
      },
    },
  ],
  commonMistakes: [
    {
      mistake:
        'Omitting the file extension in a relative ESM import (import { x } from "./utils") and getting ERR_MODULE_NOT_FOUND at runtime even though the editor shows no error.',
      correction:
        'Write the full specifier: "./utils.js" (or "./utils.ts" when running TypeScript directly). Configure TypeScript with module and moduleResolution set to NodeNext so the compiler reports missing extensions during development.',
    },
    {
      mistake:
        'Using __dirname or require in a file that is treated as ESM and getting "ReferenceError: __dirname is not defined in ES module scope".',
      correction:
        'Use import.meta.dirname / import.meta.filename (Node 20.11+), or fileURLToPath(import.meta.url) with path.dirname. If you really need require, create it with createRequire(import.meta.url).',
    },
    {
      mistake:
        'Reassigning exports (exports = fn) in CommonJS and expecting require to return it.',
      correction:
        'require returns module.exports. Assign module.exports = fn, or add properties to exports without replacing the object.',
    },
    {
      mistake:
        'Putting build and test tools in dependencies, or runtime libraries in devDependencies, so production images are bloated or fail to start with "Cannot find module".',
      correction:
        'Anything imported by the running server belongs in dependencies. Compilers, test runners, linters and type packages belong in devDependencies. Install in CI/Docker with npm ci and verify the production install with npm ci --omit=dev.',
    },
    {
      mistake:
        'Deleting package-lock.json or running npm install in CI, causing different dependency versions in different environments.',
      correction:
        'Commit the lockfile, use npm ci in CI and Docker builds, and upgrade dependencies deliberately (npm update or a bot) with tests, so every environment resolves identical versions.',
    },
  ],
  interviewQuestions: [
    {
      id: 'day-02-q1',
      topic: 'node-runtime',
      question: 'What are the main differences between CommonJS and ES modules in Node.js?',
      answer:
        'CommonJS uses require() and module.exports. It loads synchronously and dynamically (require can be called conditionally with computed paths), caches the result per resolved filename, exports copies of values, and wraps each file in a function that injects require, module, exports, __filename and __dirname. ES modules use static import/export, are parsed and linked before evaluation (so missing exports fail early and tools can tree-shake), load asynchronously, support top-level await, are always strict mode, export live read-only bindings, and use import.meta instead of __dirname. In ESM relative imports must include file extensions. Node selects the system by file extension (.mjs/.cjs) or the package.json "type" field. Interop is asymmetric: ESM can import CJS easily; CJS uses dynamic import() (or require(esm) on recent Node versions) to load ESM.',
    },
    {
      id: 'day-02-q2',
      topic: 'node-runtime',
      question: 'How does Node.js cache modules, and why does it matter?',
      answer:
        'In CommonJS, the first require of a file resolves it to an absolute path, executes it and stores module.exports in require.cache under that path; later requires return the cached object without re-running the file. ESM keeps an equivalent module map keyed by URL, so each module is evaluated once per process. Consequences: modules behave as singletons (a shared logger or DB pool), top-level side effects happen once, and module-level state is shared by all requests in a process. Pitfalls include tests that leak state between cases, accidentally duplicated singletons when two versions of a package are installed at different paths, and circular dependencies where one module sees a half-initialized export. Mitigations: export factories, inject dependencies, build the object graph in one composition root, and keep import-time side effects minimal.',
    },
    {
      id: 'day-02-q3',
      topic: 'node-runtime',
      question: 'You must use an ESM-only npm package from an existing CommonJS codebase. What are your options?',
      answer:
        'There are three. (1) Dynamic import: const mod = await import("pkg") works anywhere in CJS inside an async function, at the cost of asynchronous access. (2) require(esm): Node 22.12+ and 20.19+ allow require() on ES modules without a flag, provided the whole dependency graph of that module is synchronous (no top-level await anywhere in it, otherwise ERR_REQUIRE_ASYNC_MODULE). It returns the module namespace object, so a default export is normally reached as .default, which means existing code may need a small adjustment. Earlier versions throw ERR_REQUIRE_ESM unless the experimental flag is set. (3) Migrate the project to ESM by setting "type": "module", adding extensions to relative imports, replacing __dirname with import.meta.dirname, and renaming CJS-only config files to .cjs. For a long-lived service, migration is usually the cleanest outcome. As an alternative, pin to an older CJS-compatible major version of the package if security and maintenance allow it, or bundle the code with a tool that handles interop.',
    },
    {
      id: 'day-02-q4',
      topic: 'node-runtime',
      question: 'Explain the "exports" field in package.json and why it can break existing imports.',
      answer:
        'The "exports" field declares a package\'s public entry points and optionally maps them conditionally (import, require, node, default, types). When present it encapsulates the package: any subpath not listed cannot be imported and fails with ERR_PACKAGE_PATH_NOT_EXPORTED, even if the file exists. This lets maintainers refactor internals safely and ship different builds for ESM and CJS consumers. It can break consumers who used deep imports like pkg/lib/internal.js because those paths were never part of the contract. The fix is to use documented entry points. For your own libraries and monorepo packages, define exports early, keep the list small, and treat additions as part of your semantic-versioning surface.',
    },
    {
      id: 'day-02-q5',
      topic: 'node-runtime',
      question: 'What is the difference between npm install and npm ci, and what do ^ and ~ mean in version ranges?',
      answer:
        'npm install resolves package.json ranges, may update the lockfile and installs into the existing node_modules. npm ci is for automated environments: it requires a lockfile, removes node_modules, installs exactly the locked versions, errors if package.json and the lockfile are out of sync and never writes the lockfile. This makes builds reproducible and usually faster. In semver ranges ^1.4.2 allows updates that do not change the leftmost non-zero digit (>=1.4.2 <2.0.0, and ^0.4.2 means >=0.4.2 <0.5.0), while ~1.4.2 allows only patch updates (>=1.4.2 <1.5.0). Exact versions pin completely. Even with caret ranges the lockfile guarantees the same resolved version until you deliberately update.',
    },
  ],
} satisfies LessonContent;
