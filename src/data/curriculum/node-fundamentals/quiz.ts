import type { Quiz } from '../../../types';

/** Module 1 quiz. Increment `version` whenever questions or correct answers change. */
export const quiz = {
  id: 'quiz-node-fundamentals',
  moduleId: 'node-fundamentals',
  title: 'Node.js Fundamentals Quiz',
  version: 1,
  questions: [
    {
      id: 'nf-q1',
      prompt: 'Which statement best describes Node.js?',
      choices: [
        { id: 'a', text: 'A JavaScript framework for building web servers, like Express.' },
        { id: 'b', text: 'A JavaScript runtime that combines the V8 engine with libuv and a standard library for I/O.' },
        { id: 'c', text: 'A new programming language that compiles to JavaScript.' },
        { id: 'd', text: 'A browser extension that lets JavaScript read local files.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'Node.js is a runtime: V8 executes the JavaScript, libuv provides the event loop, the thread pool and asynchronous I/O, and built-in modules such as fs and http expose operating-system features. Express is a framework built on top of it.',
    },
    {
      id: 'nf-q2',
      prompt: 'In a Node script run with "node app.js --port 8080", where does the string "--port" appear in process.argv?',
      choices: [
        { id: 'a', text: 'process.argv[0]' },
        { id: 'b', text: 'process.argv[1]' },
        { id: 'c', text: 'process.argv[2]' },
        { id: 'd', text: 'It is not included; flags are parsed into process.env.' },
      ],
      correctChoiceId: 'c',
      explanation:
        'argv[0] is the path to the node executable, argv[1] is the script path, and user-supplied arguments start at index 2. Environment variables live in process.env, a separate object.',
    },
    {
      id: 'nf-q3',
      prompt: 'A file named util.js is inside a package whose package.json has "type": "module". What does Node do with it?',
      choices: [
        { id: 'a', text: 'Treats it as an ES module; relative imports of it need the full file extension.' },
        { id: 'b', text: 'Treats it as CommonJS because the extension is .js.' },
        { id: 'c', text: 'Refuses to run it unless it is renamed to .mjs.' },
        { id: 'd', text: 'Treats it as ES module but resolves "./util" without the extension automatically.' },
      ],
      correctChoiceId: 'a',
      explanation:
        'The nearest package.json "type" field decides how .js files are interpreted. In ES modules, Node does not guess extensions, so import "./util.js" must be written in full. (Bundlers add this convenience, Node does not.)',
    },
    {
      id: 'nf-q4',
      prompt: 'In CommonJS, a module declares function add and then runs exports = { add } (it never assigns module.exports). Another file calls require() on it. What does the caller receive?',
      choices: [
        { id: 'a', text: 'The object { add }.' },
        { id: 'b', text: 'An empty object, because require returns module.exports and the reassignment only changed the local exports variable.' },
        { id: 'c', text: 'undefined.' },
        { id: 'd', text: 'A SyntaxError is thrown when the module loads.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'exports starts as a reference to module.exports. Reassigning exports rebinds the local variable only; require always returns module.exports, which is still the original empty object. Assign to module.exports instead.',
    },
    {
      id: 'nf-q5',
      prompt: 'A CommonJS entry file runs these four statements at the top level, in this order: console.log("sync"), setTimeout(fn, 0), Promise.resolve().then(fn), process.nextTick(fn). In what order do they run?',
      choices: [
        { id: 'a', text: 'sync log, setTimeout callback, Promise.resolve().then callback, nextTick callback' },
        { id: 'b', text: 'sync log, Promise.resolve().then callback, nextTick callback, setTimeout callback' },
        { id: 'c', text: 'sync log, nextTick callback, Promise.resolve().then callback, setTimeout callback' },
        { id: 'd', text: 'nextTick callback, sync log, Promise.resolve().then callback, setTimeout callback' },
      ],
      correctChoiceId: 'c',
      explanation:
        'Synchronous code finishes first. Then Node drains the nextTick queue, then the microtask (Promise) queue, and only afterwards runs the next macrotask such as the timer. (In an ES module entry file the Promise reaction runs before nextTick.)',
    },
    {
      id: 'nf-q6',
      prompt: 'Which of these operations does NOT use the libuv thread pool?',
      choices: [
        { id: 'a', text: 'fs.readFile' },
        { id: 'b', text: 'crypto.pbkdf2 (async)' },
        { id: 'c', text: 'dns.lookup' },
        { id: 'd', text: 'Receiving data on a TCP socket' },
      ],
      correctChoiceId: 'd',
      explanation:
        'Sockets use non-blocking OS facilities (epoll, kqueue, IOCP), so thousands of connections need no threads. File-system calls, async crypto such as pbkdf2 and dns.lookup run on the thread pool, which has four threads by default.',
    },
    {
      id: 'nf-q7',
      prompt: 'What is the main reason to prefer stream.pipeline() over chaining readable.pipe(transform).pipe(writable)?',
      choices: [
        { id: 'a', text: 'pipeline coordinates failure: it reports the error and destroys the stages that are still active, preventing leaked file descriptors and unhandled error events.' },
        { id: 'b', text: 'pipeline is always faster because it uses multiple threads.' },
        { id: 'c', text: 'pipeline is the only way to get backpressure.' },
        { id: 'd', text: 'pipe() cannot be used with files.' },
      ],
      correctChoiceId: 'a',
      explanation:
        'pipe() handles flow control but not failure: an error leaves other streams open. pipeline wires error propagation and cleanup (streams that already ended or finished are left alone), and its Promise form integrates with try/catch and AbortSignal.',
    },
    {
      id: 'nf-q8',
      prompt: 'writable.write(chunk) returns false. What should the producer do?',
      choices: [
        { id: 'a', text: 'Treat it as an error and destroy the stream.' },
        { id: 'b', text: 'Call write again immediately; false only means the chunk was rejected.' },
        { id: 'c', text: 'Nothing; the return value is informational and has no effect on memory.' },
        { id: 'd', text: 'Stop writing until the "drain" event fires, because the internal buffer has reached highWaterMark.' },
      ],
      correctChoiceId: 'd',
      explanation:
        'false signals backpressure: the chunk was accepted but the buffer is full. Continuing to write grows memory without bound. Wait for "drain" (or use pipeline, which does this automatically).',
    },
    {
      id: 'nf-q9',
      prompt: 'You wrap a slow database call with Promise.race([query, timeoutPromise]) and the timeout wins. What happens to the query?',
      choices: [
        { id: 'a', text: 'It is cancelled automatically when the race settles.' },
        { id: 'b', text: 'It keeps running, because Promise.race does not cancel the losing operation; use an AbortSignal that the operation observes.' },
        { id: 'c', text: 'It throws an AbortError inside the query code.' },
        { id: 'd', text: 'It is paused and resumed if the client retries.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'Promises cannot be cancelled. Race only stops waiting. Real cancellation is cooperative: pass AbortSignal.timeout(ms) (or a controller) to APIs that accept a signal so the work actually stops and frees resources.',
    },
    {
      id: 'nf-q10',
      prompt: 'In this module\'s notes API, which HTTP status code is returned when a request body is valid JSON but fails validation (for example "text" is an empty string)?',
      choices: [
        { id: 'a', text: '200 OK with an error field in the body' },
        { id: 'b', text: '422 Unprocessable Content' },
        { id: 'c', text: '404 Not Found' },
        { id: 'd', text: '500 Internal Server Error' },
      ],
      correctChoiceId: 'b',
      explanation:
        'The client sent something well-formed but semantically invalid, which is a client error. The notes API uses 400 for malformed input such as unparseable JSON and 422 for valid syntax that fails validation. (Some other APIs use 400 for both; that is a convention choice, but the choice of policy should be consistent.) 5xx would wrongly signal a server fault and invite retries.',
    },
    {
      id: 'nf-q11',
      prompt: 'Why can calling fs.readFileSync inside an HTTP request handler hurt a Node server even if the file is small?',
      choices: [
        { id: 'a', text: 'It blocks the single JavaScript thread, so every other request, timer and health check waits until it returns.' },
        { id: 'b', text: 'It leaks file descriptors on every call.' },
        { id: 'c', text: 'It is not available on Linux.' },
        { id: 'd', text: 'It always returns a Buffer larger than the file.' },
      ],
      correctChoiceId: 'a',
      explanation:
        'Synchronous APIs run on the main thread and stop the event loop for their duration. Use fs/promises in request paths and keep sync calls to startup code or one-shot scripts.',
    },
    {
      id: 'nf-q12',
      prompt: 'An endpoint builds a path with path.join("/srv/uploads", req.query.name). What is the primary security risk, and the right defence?',
      choices: [
        { id: 'a', text: 'Path traversal ("../../etc/passwd"); resolve against a fixed root and verify with path.relative that the result stays inside it (or avoid user-controlled names).' },
        { id: 'b', text: 'Cross-site scripting; escape the name with encodeURIComponent.' },
        { id: 'c', text: 'SQL injection; use parameterized queries.' },
        { id: 'd', text: 'There is no risk because path.join sanitizes its input.' },
      ],
      correctChoiceId: 'a',
      explanation:
        'path.join normalizes ".." segments, which lets an attacker walk out of the intended directory. Contain the resolved path inside a fixed root (compare using path.relative, not startsWith), consider symlinks with realpath, and prefer generated IDs over user-supplied file names.',
    },
  ],
} satisfies Quiz;
