import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    'Explain what Node.js is (V8 + libuv + C++ bindings + a standard library) and why it is a runtime rather than a language or a framework.',
    'Distinguish browser page globals (window, document) from Node runtime APIs (process, Buffer) and CommonJS module variables (__dirname).',
    'Describe the single-threaded JavaScript execution model and where the non-JavaScript threads live (libuv thread pool, OS network polling).',
    'Run JavaScript and TypeScript files from the terminal, pass command-line arguments with process.argv, and read configuration from process.env.',
    'Use exit codes (process.exitCode, process.exit) correctly so shells, CI pipelines and orchestrators can tell success from failure.',
    'Choose a Node version deliberately (LTS vs Current), pin it for a project, and know which web-standard APIs (fetch, AbortController, structuredClone) you can rely on server-side.',
    'Map familiar frontend concepts (bundlers, dev server, env variables, console, window) onto their backend counterparts.',
  ],
  sections: [
    {
      id: 'what-is-node',
      title: 'What Node.js actually is',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'Node.js is a JavaScript runtime: a program that embeds a JavaScript engine and gives your code access to things a browser tab never would, such as reading files, opening TCP sockets, spawning processes and listening on ports. It is not a language (the language is still ECMAScript), not a framework (it has no opinion about routing or architecture), and not a thread of the browser that escaped to the server.',
        },
        {
          kind: 'paragraph',
          text:
            'As a frontend developer you already use a runtime every day: Chrome ships V8 plus the Web Platform (DOM, fetch, timers, storage). Node ships the same V8 engine plus a different platform: an operating-system platform. The language semantics, Promises, async/await, classes, destructuring and so on are identical. What changes is the set of objects that exist around the language.',
        },
        {
          kind: 'list',
          items: [
            'V8: Google\'s JavaScript engine. It parses your source, compiles it to machine code (JIT) and manages memory and garbage collection. Chrome and Node share it.',
            'libuv: a C library that provides the event loop, asynchronous file-system and DNS operations, a thread pool and cross-platform wrappers over epoll (Linux), kqueue (macOS) and IOCP (Windows).',
            'C++ bindings and built-in modules: glue code that exposes libuv and OS features to JavaScript as modules such as node:fs, node:http, node:net, node:crypto and node:zlib.',
            'Web-standard APIs: modern Node also implements many browser APIs on purpose (fetch, URL, AbortController, TextEncoder, structuredClone, Blob, ReadableStream), so a lot of frontend knowledge transfers directly.',
          ],
        },
        {
          kind: 'paragraph',
          text:
            'Why does this matter for a backend? Because every performance and correctness property you will care about later (how many requests one process can serve, why one slow loop freezes every user, why a stream is better than readFile for a 2 GB upload) falls out of this architecture. Day 1 is about building the correct mental model; the next six days refine it.',
        },
      ],
    },
    {
      id: 'architecture-internals',
      title: 'Inside the runtime: one JS thread, many helpers',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'Your JavaScript runs on a single thread, exactly like it does in a browser tab. There is one call stack, so only one piece of your code executes at any instant. Node scales anyway because most backend work is waiting: waiting for a database reply, a disk read, a downstream HTTP call. Waiting does not need your thread. Node hands the operation to the operating system or to a helper thread, goes on running other JavaScript, and is notified when the result is ready.',
        },
        {
          kind: 'list',
          items: [
            'Network I/O (TCP, HTTP, UDP, pipes) is handled with non-blocking OS facilities (epoll/kqueue/IOCP). No thread per connection is needed, so one process can hold tens of thousands of idle sockets.',
            'File-system calls, DNS lookups via getaddrinfo (dns.lookup), crypto work such as pbkdf2/scrypt, and zlib compression run on libuv\'s thread pool (4 threads by default, adjustable with UV_THREADPOOL_SIZE). Your JS thread is not blocked, but the pool can saturate.',
            'JavaScript callbacks, Promise continuations and everything you write run on the main thread. If you run a CPU-heavy loop there, nothing else, including incoming requests, progresses until it finishes.',
            'worker_threads and child_process exist for real CPU parallelism; they are the escape hatch, not the default model.',
          ],
        },
        {
          kind: 'paragraph',
          text:
            'A useful analogy from React: your component code runs on the main thread, and a long synchronous computation inside render makes the UI jank because the same thread must also paint and handle clicks. In Node the "UI" is every connected client. A 200 ms synchronous loop is a 200 ms outage for everyone connected to that process. Day 3 goes deep into how the event loop schedules work; for now remember the rule: do not block the main thread.',
        },
      ],
    },
    {
      id: 'browser-vs-node',
      title: 'Browser JavaScript vs Node.js: what disappears and what appears',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'There is no window, document, page DOM or alert. Node does not enforce browser CORS rules on its outbound requests. In exchange you gain access to the operating system.',
        },
        {
          kind: 'list',
          items: [
            'Global object: window / self in the browser, globalThis everywhere. Node has global too, which is simply globalThis. Prefer globalThis in portable code.',
            'Process information: Node adds process (argv, env, cwd(), pid, platform, memoryUsage(), exit codes, signals). A browser has no equivalent.',
            'Binary data: browsers use ArrayBuffer/Uint8Array/Blob; Node adds Buffer, a Uint8Array subclass with encoding helpers. See Day 5.',
            'Modules: browsers use ES modules via script type="module" (or a bundler). Node supports both CommonJS (require) and ES modules (import). See Day 2.',
            'Storage: Node introduced Web Storage in 22.4 behind a flag and enabled it by default in 25. When configured, localStorage uses a server-side file shared across requests; sessionStorage is in memory, not a browser tab or user session. Keep per-user data in an explicitly scoped store.',
            'Networking: browsers can only make outbound HTTP(S)/WebSocket requests and are restricted by CORS. Node can listen on ports, make raw TCP connections, talk to Unix sockets and call any host.',
            'Dev tooling: there is no HMR dev server by default. Use node --watch for restart-on-change, or tools like tsx and nodemon, plus the Node inspector (node --inspect) with Chrome DevTools.',
            'Environment variables: frontend builds bake VITE_* or NEXT_PUBLIC_* values into the bundle at build time. Node reads process.env at run time, which is how the same artifact is configured differently per environment.',
          ],
        },
        {
          kind: 'code',
          example: {
            title: 'Probing the Node environment (globals.js)',
            language: 'javascript',
            code: `console.log(typeof window);
console.log(typeof document);
console.log(typeof globalThis);
console.log(typeof process);
console.log(globalThis === global);
console.log(typeof fetch, typeof structuredClone, typeof AbortController);`,
            expectedOutput: `undefined
undefined
object
object
true
function function function`,
          },
        },
        {
          kind: 'paragraph',
          text:
            'typeof on an undeclared identifier returns the string "undefined" instead of throwing, which makes it the safe way to feature-detect an environment. Writing window.innerWidth directly would throw "ReferenceError: window is not defined". That error message is the classic first-week Node mistake, usually caused by importing a UI library or touching window in code that was meant to be shared with the backend.',
        },
      ],
    },
    {
      id: 'running-code',
      title: 'Running code: files, the REPL, watch mode and TypeScript',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'A Node program is just a file you pass to the node executable. There is no HTML page to load and no bundler required. The process starts, runs the file top to bottom, then keeps running as long as something could still produce events (an open server socket, a pending timer, an active stream). When nothing can possibly happen any more, the event loop is empty and the process exits by itself. That is why a script that only logs ends instantly while a server stays up.',
        },
        {
          kind: 'code',
          example: {
            title: 'Everyday Node commands',
            language: 'sh',
            code: `node --version              # which runtime am I on?
node script.js              # run a file
node -e "console.log(1+1)"  # evaluate an expression
node                        # start the REPL (type .exit to leave)
node --watch server.js      # restart automatically when files change
node --env-file=.env app.js # load KEY=value pairs from a file (Node 20.6+)
node --inspect app.js       # allow Chrome DevTools to debug the process`,
            expectedOutput: `The first command prints a version such as v22.15.0. "node -e" prints 2. The other commands start processes: a script that runs to completion, a REPL prompt, a watcher that re-runs on save, a process with variables loaded from .env, and a process listening for a debugger on port 9229.`,
          },
        },
        {
          kind: 'paragraph',
          text:
            'TypeScript: Node does not understand type annotations in older versions, so the usual workflow is to compile with tsc or run through a loader such as tsx. Recent Node releases (22.18+ and 24+) can run .ts files directly by stripping type annotations without type checking. That only supports "erasable" syntax: enums, namespaces and constructor parameter properties are not allowed in that mode, and relative imports must include the .ts extension. Whatever tool you use, run tsc --noEmit in CI because stripping types does not check them. The TypeScript examples in this course avoid non-erasable syntax so they run in any of these setups.',
        },
        {
          kind: 'paragraph',
          text:
            'Choosing a version: Node\'s release schedule decides which lines are supported. Through Node 26 the project shipped two majors a year and promoted the even-numbered ones (22, 24) to LTS (Long Term Support) after a few months as Current; from Node 27 the project moves to one major a year, so "even means LTS" stops being a reliable rule. Do not pick by parity: open the release schedule (nodejs.org/en/about/previous-releases) and choose a line whose status is Active LTS or Maintenance LTS, then plan the upgrade before its end-of-life date. Production services should run such a line. Record the tested range in package.json (for this course\'s 22.x setup, "engines": { "node": "^22.18.0" }, which is the first 22.x release that runs .ts files without a flag), pin the actual version in a .nvmrc file, your CI configuration or your Dockerfile base image, and run CI on it. A lower bound such as ">=22" documents a minimum; it neither pins a version nor checks for a feature.',
        },
      ],
    },
    {
      id: 'process-object',
      title: 'The process object: arguments, environment and exit codes',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'process is the Node-specific global that represents the running program. Three parts of it matter on day one. process.argv is an array of strings: element 0 is the path to the node executable, element 1 is the script path, and everything after is what the caller typed. Slice from index 2 to get real arguments. process.env is an object of string values copied from the environment; every value is a string or undefined, never a number or boolean. process.exitCode / process.exit() set the numeric exit status that the shell sees.',
        },
        {
          kind: 'code',
          example: {
            title: 'Parsing command-line flags (greet.ts)',
            language: 'typescript',
            code: `const args: string[] = process.argv.slice(2);

function readFlag(name: string): string | undefined {
  const index = args.indexOf('--' + name);
  return index === -1 ? undefined : args[index + 1];
}

const name = readFlag('name') ?? 'world';
const shout = args.includes('--shout');
const message = 'Hello, ' + name + '!';

console.log(shout ? message.toUpperCase() : message);

// Run:  node greet.ts --name Ada --shout`,
            expectedOutput: `HELLO, ADA!`,
          },
        },
        {
          kind: 'paragraph',
          text:
            'For anything beyond a couple of flags, use the built-in parseArgs from node:util instead of hand-rolling a parser; it handles --key=value, short flags and booleans. The hand-written version above is shown because it makes the shape of process.argv visible.',
        },
        {
          kind: 'paragraph',
          text:
            'Environment variables are the standard way to configure a backend (the Twelve-Factor App principle): the same build artifact runs on your laptop, staging and production, and only the environment differs. Because values are strings, you must validate and convert them at startup and fail fast if they are wrong. A server that boots with PORT=undefined and fails ten minutes later is much harder to diagnose than one that refuses to start with a clear message.',
        },
        {
          kind: 'code',
          example: {
            title: 'Fail-fast configuration with exit codes (config.ts)',
            language: 'typescript',
            code: `interface AppConfig {
  port: number;
  nodeEnv: 'development' | 'production' | 'test';
}

function loadConfig(env: NodeJS.ProcessEnv): AppConfig {
  const port = Number(env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535, got "' + env.PORT + '"');
  }
  const nodeEnv = env.NODE_ENV ?? 'development';
  if (nodeEnv !== 'development' && nodeEnv !== 'production' && nodeEnv !== 'test') {
    throw new Error('NODE_ENV must be development, production or test, got "' + nodeEnv + '"');
  }
  return { port, nodeEnv };
}

try {
  const config = loadConfig(process.env);
  console.log('Starting in ' + config.nodeEnv + ' mode on port ' + config.port);
} catch (error) {
  console.error('Configuration error: ' + (error as Error).message);
  process.exitCode = 1; // non-zero = failure for shells, CI and orchestrators
}

// Run (POSIX):       PORT=8080 NODE_ENV=production node config.ts
// Run (PowerShell):  $env:PORT = "8080"; $env:NODE_ENV = "production"; node config.ts`,
            expectedOutput: `With no variables set:
Starting in development mode on port 3000

With PORT=8080 NODE_ENV=production:
Starting in production mode on port 8080

With PORT=abc (printed to stderr, exit status 1):
Configuration error: PORT must be an integer between 1 and 65535, got "abc"`,
          },
        },
        {
          kind: 'paragraph',
          text:
            'Exit codes: 0 means success; any non-zero value means failure. CI systems, Docker, Kubernetes, systemd and shell scripts (&&, ||) all rely on this. Prefer assigning process.exitCode and letting the process end naturally, which gives pending writes to stdout and open resources a chance to flush. process.exit(1) terminates immediately and can truncate output that is still buffered, particularly when stdout is a pipe. Reserve it for emergencies. Also remember that console.error writes to stderr and console.log to stdout; log aggregators and shells treat them as separate streams.',
        },
      ],
    },
    {
      id: 'react-comparison',
      title: 'Mapping what you know: React/Vue concepts on the backend',
      blocks: [
        {
          kind: 'list',
          items: [
            'npm run dev (Vite/webpack dev server) ↔ node --watch or tsx watch. There is no hot module replacement; a change restarts the whole process, so in-memory state is lost. That is a good reminder that process memory is not storage.',
            'import.meta.env.VITE_API_URL ↔ process.env.API_URL. Frontend variables are public by definition because they ship to the browser; backend variables may hold secrets and must never be logged or returned in responses.',
            'Component props/state ↔ function arguments and database rows. A backend request handler is closer to a pure function from (request, dependencies) to response than to a stateful component. Keep per-request state local to the handler; module-level variables are shared by every request in that process.',
            'useEffect cleanup ↔ resource cleanup (close server, drain connections, release DB pool). Day 6 and Day 33 cover this properly.',
            'Error boundaries ↔ centralized error handling that converts exceptions into HTTP responses. An uncaught exception in Node by default terminates the process; there is no UI left to render a fallback.',
            'Bundler + tree shaking ↔ usually no bundler for servers. Node loads files directly from disk and node_modules at startup. Bundling is optional (serverless cold starts, single-binary deploys).',
            'Browser DevTools network tab ↔ curl, logs, and tools such as Postman or the VS Code REST client. You are now the one being called, so you need to observe incoming traffic yourself.',
          ],
        },
        {
          kind: 'paragraph',
          text:
            'The deepest shift is trust. Code in a browser runs on the user\'s machine and is assumed hostile or modified. Code on your server runs in your environment but receives input from the whole internet. Every value from outside (request body, query string, headers, environment, file contents) is untrusted data until validated. You will practice this every day of the course.',
        },
      ],
    },
    {
      id: 'real-world',
      title: 'Real-world backend scenarios for these basics',
      blocks: [
        {
          kind: 'list',
          items: [
            'Database migration CLI: a script that reads --direction up|down from process.argv, connects using DATABASE_URL, and exits with code 1 when any migration fails so the deployment pipeline stops.',
            'Container startup: a Docker image runs node dist/server.js. The orchestrator injects PORT and DATABASE_URL. If configuration validation fails, the container exits non-zero immediately and the orchestrator reports a crash loop instead of routing traffic to a half-configured instance.',
            'Cron-style job: a nightly report script runs, writes a file, logs a summary to stdout and exits 0. A process that never exits (because a DB pool is still open) would block the scheduler, so understanding why a process stays alive is a practical skill.',
            'Local development parity: node --env-file=.env.local --watch src/server.ts gives hot restarts with developer-specific configuration without any extra dependency.',
            'Diagnosing "works on my machine": printing process.version, process.platform and process.arch at startup (and in your health endpoint) quickly reveals mismatched runtimes between environments.',
          ],
        },
        {
          kind: 'paragraph',
          text:
            'Keep these scenarios in mind as you read the later lessons. Nearly every production incident you will debug in Node traces back to one of four themes introduced here: blocking the main thread, mis-configured environment, unhandled failure, or a resource that was never released so the process would not exit.',
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-01-ex1',
      prompt:
        'Without running it, predict the output of "node -e \"console.log(process.argv.length)\" a b c". Then explain how you would print only the user-supplied arguments.',
      solution: {
        explanation:
          'process.argv always starts with the path to the node executable and the path to the script, followed by user arguments. With node -e there is no script file, so argv contains the executable path plus the three arguments: length 4. In a normal script file, node script.js a b c produces length 5. To get only user input, slice(2) for script files. When using -e, argv[1] is the first extra argument, so slice(1) is needed; this is one reason real programs use files and parseArgs. Always verify assumptions about argv with a quick console.log(process.argv) rather than guessing.',
        example: {
          title: 'Only user arguments',
          language: 'javascript',
          code: `// args.js
const userArgs = process.argv.slice(2);
console.log(userArgs);
// node args.js a b c`,
          expectedOutput: `[ 'a', 'b', 'c' ]`,
        },
      },
    },
    {
      id: 'day-01-ex2',
      prompt:
        'Write a function readPort(env) that returns a valid TCP port number from env.PORT, defaulting to 3000 when PORT is undefined, and throwing a descriptive Error when the value is not an integer from 1 to 65535. Why is Number("") a trap?',
      solution: {
        explanation:
          'Environment values are strings, so convert explicitly and validate the result. Number("") is 0 (and Number("  ") is 0), so an empty PORT silently becomes 0, which means "pick a random free port" when passed to listen, a very confusing production bug. Check for undefined and empty string before converting, then use Number.isInteger and a range check. Number("8080abc") is NaN, which Number.isInteger rejects, whereas parseInt("8080abc") would return 8080 and hide the typo; prefer Number over parseInt for strict validation.',
        example: {
          title: 'readPort',
          language: 'typescript',
          code: `function readPort(env: NodeJS.ProcessEnv): number {
  const raw = env.PORT;
  if (raw === undefined) return 3000;
  if (raw.trim() === '') throw new Error('PORT is set but empty');
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Invalid PORT "' + raw + '": expected an integer from 1 to 65535');
  }
  return port;
}

console.log(readPort({}));
console.log(readPort({ PORT: '8080' }));
try { readPort({ PORT: '' }); } catch (e) { console.log((e as Error).message); }`,
          expectedOutput: `3000
8080
PORT is set but empty`,
        },
      },
    },
    {
      id: 'day-01-ex3',
      prompt:
        'On a POSIX system, a teammate runs node report.js | gzip > out.json.gz. The script calls process.exit(1) immediately after console.log(JSON.stringify(bigReport)); sometimes the decompressed JSON is incomplete. Why can stdout be truncated, and how would you fix it?',
      solution: {
        explanation:
          'Whether a write to process.stdout is synchronous or asynchronous depends on the destination and the platform (files, terminals and pipes behave differently, and Windows differs from POSIX), so you cannot assume it is complete when console.log returns. process.exit() terminates the process immediately without waiting for the pending write to flush, so large output can be cut off. The fix is to set process.exitCode = 1 and let the event loop drain naturally, or, if you truly must exit at a precise point, wait for the write callback of process.stdout.write before exiting. Setting exitCode is simplest and keeps cleanup hooks and open handles working normally.',
        example: {
          title: 'Let the process drain',
          language: 'javascript',
          code: `const report = { rows: Array.from({ length: 5 }, (_, i) => ({ id: i })) };
process.stdout.write(JSON.stringify(report) + '\\n');
process.exitCode = 1; // exits with 1 after stdout has flushed`,
          expectedOutput: `{"rows":[{"id":0},{"id":1},{"id":2},{"id":3},{"id":4}]}
(exit status 1)`,
        },
      },
    },
    {
      id: 'day-01-ex4',
      prompt:
        'You moved a utility from a React app to a Node script and it throws "ReferenceError: window is not defined" because it reads window.location.hostname. Redesign it so the same function works in both environments and is testable.',
      solution: {
        explanation:
          'Do not branch on typeof window deep inside the logic. Instead inject the dependency: accept the hostname (or a small interface) as a parameter so each environment supplies its own value. The browser caller passes window.location.hostname, the Node caller passes a value from process.env or parsed request headers. This is the same dependency-injection principle you will use for services and tests later: pure functions with explicit inputs are easy to test and have no hidden dependency on the global environment. If you must feature-detect, use typeof window !== "undefined" at the edge of the program only.',
        example: {
          title: 'Inject the environment',
          language: 'typescript',
          code: `export function apiBaseUrl(hostname: string): string {
  return hostname === 'localhost' ? 'http://localhost:3000' : 'https://api.' + hostname;
}

// Browser:  apiBaseUrl(window.location.hostname)
// Node:     apiBaseUrl(process.env.APP_HOST ?? 'localhost')
console.log(apiBaseUrl('localhost'));
console.log(apiBaseUrl('example.com'));`,
          expectedOutput: `http://localhost:3000
https://api.example.com`,
        },
      },
    },
  ],
  commonMistakes: [
    {
      mistake:
        'Using browser-only globals (window, document, alert) in code that runs on the server, or importing a UI library into backend modules.',
      correction:
        'Keep shared code free of environment globals and pass dependencies in as arguments. Use typeof x !== "undefined" for rare feature detection and use files, databases or caches for persistence on the server.',
    },
    {
      mistake:
        'Treating process.env values as typed data (if (process.env.ENABLE_CACHE) for "false", or Number(process.env.PORT) without validation).',
      correction:
        'Every environment value is a string or undefined. The string "false" is truthy. Parse and validate configuration once at startup into a typed object, and fail fast with a clear error and a non-zero exit code.',
    },
    {
      mistake:
        'Calling process.exit() casually, for example in the middle of async work or right after logging.',
      correction:
        'Set process.exitCode and let the program finish naturally so output flushes and cleanup runs. If you need a controlled shutdown, close servers and connections first (Day 33), then exit.',
    },
    {
      mistake:
        'Assuming the production Node version matches the laptop version and using features (fetch, import.meta.dirname, native TypeScript stripping) that are missing on the server.',
      correction:
        'Declare a tested engines range in package.json, pin an actual version in .nvmrc and the Docker base image tag, run CI on that version, and check the Node documentation "Added in" notes before using newer APIs.',
    },
    {
      mistake:
        'Storing state in module-level variables or process memory (sessions, counters, caches) and expecting it to survive restarts or be shared across multiple instances.',
      correction:
        'Process memory is per-process and lost on restart or deploy. Use a database or shared store for durable or cross-instance state; use in-memory caches only for data that is safe to lose and recompute.',
    },
  ],
  interviewQuestions: [
    {
      id: 'day-01-q1',
      topic: 'node-runtime',
      question: 'What is Node.js, and how is it different from running JavaScript in a browser?',
      answer:
        'Node.js is a JavaScript runtime built on Google\'s V8 engine plus libuv (event loop, thread pool, async I/O) and a standard library exposed through C++ bindings. The language is the same ECMAScript as in browsers, but the surrounding platform is different. Browsers provide the DOM, window, storage and CORS-restricted networking. Node provides the file system, TCP/HTTP servers, child processes, streams, crypto, process information and environment variables, and has no DOM. Node also implements many web-standard APIs (fetch, URL, AbortController, TextEncoder) so code that only uses those can be shared. Node is not a framework or a language; it is the runtime your framework (Express, NestJS) runs on.',
    },
    {
      id: 'day-01-q2',
      topic: 'node-runtime',
      question: 'Node.js is single-threaded. How can it handle thousands of concurrent connections?',
      answer:
        'Your JavaScript executes on one thread, but I/O is non-blocking. Network operations use OS-level readiness notification (epoll, kqueue, IOCP), so one thread can watch thousands of sockets; it only runs JavaScript when an event, such as data arriving, needs handling. File-system, DNS lookup, crypto and zlib work runs on libuv\'s thread pool (default size 4) and the result is delivered back to the main thread as a callback or Promise resolution. Since most backend requests spend their time waiting on I/O, one thread is enough to interleave many of them. The limitation is CPU-bound work: a long synchronous computation blocks every request in that process, so such work should be moved to worker_threads, a child process, a queue or a separate service. Horizontal scaling (multiple processes or containers) is used to use multiple cores.',
    },
    {
      id: 'day-01-q3',
      topic: 'node-runtime',
      question:
        'What do process.argv, process.env and process.exitCode do, and what is the difference between process.exit() and setting process.exitCode?',
      answer:
        'process.argv is the array of command-line arguments: [path to node, path to script, ...user arguments], so real arguments start at index 2. process.env exposes environment variables as strings (or undefined); it is the standard configuration mechanism for deployed services and must be validated and parsed. process.exitCode sets the status the process will return when it ends naturally (0 success, non-zero failure). process.exit(code) ends the process immediately, skipping pending asynchronous work such as buffered stdout writes, open requests or cleanup logic, which can lose data. The preferred pattern is to set process.exitCode and let the event loop drain, or to perform an explicit graceful shutdown that closes servers and database pools before the process ends.',
    },
    {
      id: 'day-01-q4',
      topic: 'node-runtime',
      question:
        'Which Node.js version would you choose for a new production service, and how do you make sure every environment uses it?',
      answer:
        'Choose a release whose status on the official release schedule is Active LTS or Maintenance LTS, because it receives security and bug fixes and is supported by cloud platforms and libraries. Read the schedule rather than inferring from the version number: through Node 26 the even-numbered majors (22, 24) were the ones promoted to LTS, but the annual cycle starting with Node 27 changes that pattern. Avoid "Current" releases that are not yet LTS in production. To keep environments aligned, declare the tested range in package.json "engines" (for example ^22.18.0 for a 22.x course setup; a bare lower bound is neither a pin nor a feature check), pin an actual version in .nvmrc or .tool-versions for local version managers and in the Docker base image tag (node:22-slim, or a full patch tag for exact reproducibility), run CI on that version, and enable engine-strict or a startup check if desired. Plan upgrades before the LTS end-of-life date and use CI matrix runs on the next LTS to catch breakage early.',
    },
    {
      id: 'day-01-q5',
      topic: 'node-runtime',
      question:
        'A Node process started by a script never exits even though your code looks finished. How do you investigate?',
      answer:
        'A Node process stays alive while the event loop has active handles or pending requests: open server sockets, database connection pools, timers (setInterval or long setTimeout), open streams or child processes. First identify what is still referenced: use process.getActiveResourcesInfo() (recent Node versions) to list active handles, or temporarily add logging around cleanup. Typical culprits are a forgotten pool.end() or client.close(), a setInterval that was never cleared or unref()ed, and an HTTP server that was never closed. Fix by closing resources in a finally block or shutdown handler, calling timer.unref() for background timers that should not keep the process alive, and avoiding process.exit() as a band-aid. This is a practical way to demonstrate that you understand the event loop lifecycle.',
    },
  ],
} satisfies LessonContent;
