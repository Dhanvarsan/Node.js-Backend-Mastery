import type { Quiz } from '../../../types';

/** Module 2 quiz. Increment `version` whenever questions or correct answers change. */
export const quiz = {
  id: 'quiz-express-nestjs',
  moduleId: 'express-nestjs',
  title: 'API Development with Express and NestJS Quiz',
  version: 1,
  questions: [
    {
      id: 'en-q1',
      prompt:
        'An Express app declares app.get("/users/:id", getUser) before app.get("/users/me", getCurrentUser). What happens to GET /users/me?',
      choices: [
        { id: 'a', text: 'Express detects the ambiguity and runs both handlers in order.' },
        { id: 'b', text: 'Express refuses to start because the two routes overlap.' },
        { id: 'c', text: 'It is handled by getUser with req.params.id equal to "me"; getCurrentUser is never reached.' },
        { id: 'd', text: 'It is handled by getCurrentUser because static paths always win over parameters.' },
      ],
      correctChoiceId: 'c',
      explanation:
        'Express walks layers in registration order and the first matching layer that responds ends the walk. The pattern /users/:id matches /users/me, so declare static paths first (or have the parameter route decline with next("route")).',
    },
    {
      id: 'en-q2',
      prompt: 'In Express 5, what happens when an async route handler throws or its returned promise rejects?',
      choices: [
        { id: 'a', text: 'Express forwards the error to next(err), so it reaches the error-handling middleware.' },
        { id: 'b', text: 'The request hangs until the client times out, as in Express 4.' },
        { id: 'c', text: 'The process always exits immediately with an unhandled rejection.' },
        { id: 'd', text: 'The error is silently ignored and a 200 response with an empty body is sent.' },
      ],
      correctChoiceId: 'a',
      explanation:
        'Express 5 handles rejected promises and thrown errors from handlers and middleware by calling next(err), so asyncHandler wrappers are no longer needed. Errors outside the request promise chain (timers, floating promises) are still your responsibility.',
    },
    {
      id: 'en-q3',
      prompt: 'How does Express recognize a function as error-handling middleware?',
      choices: [
        { id: 'a', text: 'It must be registered with app.error() instead of app.use().' },
        { id: 'b', text: 'Its name must be errorHandler.' },
        { id: 'c', text: 'It must be registered before all routes so that it can catch errors early.' },
        { id: 'd', text: 'It declares exactly four parameters: (err, req, res, next).' },
      ],
      correctChoiceId: 'd',
      explanation:
        'Express checks the function arity: four parameters means error handler. Dropping the unused next parameter silently turns it into ordinary middleware. It must be registered after the routes it should protect, since it only receives errors from earlier layers.',
    },
    {
      id: 'en-q4',
      prompt: 'A POST /employees request successfully creates a new employee. Which response best follows REST conventions?',
      choices: [
        { id: 'a', text: '200 OK with { "success": true } and no other information.' },
        { id: 'b', text: '201 Created with a Location header pointing at /employees/<id> and the created resource in the body.' },
        { id: 'c', text: '204 No Content so that the client must issue another GET.' },
        { id: 'd', text: '202 Accepted, because the database write may still be in progress.' },
      ],
      correctChoiceId: 'b',
      explanation:
        '201 Created signals that a new resource exists, and Location tells the client where. 200 with a success flag hides status information from tooling, 204 is for responses without a body (such as DELETE), and 202 is for work that has only been queued.',
    },
    {
      id: 'en-q5',
      prompt: 'Why does declaring req.body as type CreateEmployeeDto not protect an endpoint from malformed input?',
      choices: [
        { id: 'a', text: 'TypeScript only checks function return types, not parameters.' },
        { id: 'b', text: 'Express rewrites type annotations at startup.' },
        { id: 'c', text: 'TypeScript types are erased at compile time, so nothing verifies the data arriving over the network at runtime.' },
        { id: 'd', text: 'Strict mode is required, and it is disabled by default in Node.js.' },
      ],
      correctChoiceId: 'c',
      explanation:
        'The compiler checks your code, not the bytes sent by clients. A runtime validation step (schema or explicit checks) must parse unknown input into a trusted typed value, which is why validation belongs at the HTTP boundary.',
    },
    {
      id: 'en-q6',
      prompt: 'What is the main security benefit of mapping database records to explicit response DTOs?',
      choices: [
        { id: 'a', text: 'Only fields that were deliberately listed reach the client, so columns such as password hashes or internal flags cannot leak by accident.' },
        { id: 'b', text: 'DTOs are encrypted automatically before being sent.' },
        { id: 'c', text: 'DTOs make HTTPS unnecessary.' },
        { id: 'd', text: 'DTOs prevent SQL injection in the database layer.' },
      ],
      correctChoiceId: 'a',
      explanation:
        'A mapper is an allow-list: a field is published only because someone wrote it down. Serializing entities directly is a deny-list approach where every new column leaks until someone remembers to hide it.',
    },
    {
      id: 'en-q7',
      prompt: 'In a layered Express application, where should a domain error such as INSUFFICIENT_BALANCE be translated into an HTTP status code?',
      choices: [
        { id: 'a', text: 'Inside the repository, so SQL errors and statuses stay together.' },
        { id: 'b', text: 'In the HTTP adapter layer (route or central error handler), using a single mapping table, while the service only throws a domain error with a code.' },
        { id: 'c', text: 'Inside the service, which should call res.status(409) directly.' },
        { id: 'd', text: 'In the database, using a trigger that sets the response status.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'Services should not know about HTTP, because the same rule may be called from a job or CLI. The adapter owns status codes; a satisfies Record<DomainErrorCode, number> table makes the mapping exhaustive at compile time.',
    },
    {
      id: 'en-q8',
      prompt: 'A NestJS ReportsService injects EmployeesService, which is provided by EmployeesModule, but the application fails at startup with "Nest can\'t resolve dependencies of the ReportsService". What is the most likely fix?',
      choices: [
        { id: 'a', text: 'Mark ReportsService with @Global().' },
        { id: 'b', text: 'Call new EmployeesService() inside ReportsService.' },
        { id: 'c', text: 'Add EmployeesService to every module\'s controllers array.' },
        { id: 'd', text: 'Have EmployeesModule export EmployeesService and have the module that declares ReportsService import EmployeesModule.' },
      ],
      correctChoiceId: 'd',
      explanation:
        'Provider visibility is controlled by modules: a provider is private unless its module exports it, and a consumer module must import the exporting module. Constructing the class manually bypasses the container and creates separate state.',
    },
    {
      id: 'en-q9',
      prompt: 'A NestJS app run through an esbuild-based TypeScript runner fails with "Nest can\'t resolve dependencies of the TasksService (?)" even though the provider is registered. What is the usual cause?',
      choices: [
        { id: 'a', text: 'Nest only supports JavaScript, not TypeScript, in development.' },
        { id: 'b', text: 'The tool does not emit decorator metadata (emitDecoratorMetadata), so the container cannot read the constructor parameter types.' },
        { id: 'c', text: 'The port is already in use by another process.' },
        { id: 'd', text: 'The provider must be declared in the controllers array.' },
      ],
      correctChoiceId: 'b',
      explanation:
        'Nest reads constructor parameter types from the design:paramtypes metadata emitted by the TypeScript compiler. esbuild-based runners such as tsx do not emit it, so use nest start, tsc, SWC or ts-node with a suitable tsconfig, or add explicit @Inject tokens.',
    },
    {
      id: 'en-q10',
      prompt: 'What does it mean when a Nest provider injects a REQUEST-scoped provider?',
      choices: [
        { id: 'a', text: 'The consumer also becomes request-scoped (scope bubbles up), so it is constructed again for every request.' },
        { id: 'b', text: 'Nothing changes; the consumer remains a singleton and shares the request-scoped instance across all requests.' },
        { id: 'c', text: 'Nest throws an error because singletons cannot depend on other scopes.' },
        { id: 'd', text: 'The request-scoped provider is converted to a singleton on first use.' },
      ],
      correctChoiceId: 'a',
      explanation:
        'A shared instance cannot hold a reference that differs per request, so scope bubbles up the dependency chain. This can silently make large parts of the graph per-request, which costs performance; prefer singletons with explicit parameters or AsyncLocalStorage.',
    },
    {
      id: 'en-q11',
      prompt: 'Which sequence correctly describes the order in which NestJS processes a request that succeeds?',
      choices: [
        { id: 'a', text: 'Pipes, guards, middleware, interceptors, handler, filters.' },
        { id: 'b', text: 'Filters, guards, pipes, handler, interceptors, middleware.' },
        { id: 'c', text: 'Guards, middleware, pipes, interceptors, handler.' },
        { id: 'd', text: 'Middleware, guards, interceptors (before), pipes, handler, interceptors (after); exception filters handle any error raised along the way.' },
      ],
      correctChoiceId: 'd',
      explanation:
        'The order is fixed by the framework: middleware, guards, interceptors before the handler, pipes on the handler arguments, the handler, then interceptors on the result. Exception filters catch anything thrown at any stage and format the error response.',
    },
    {
      id: 'en-q12',
      prompt: 'Why can a NestJS constructor parameter typed with an interface (TasksRepository) not be injected without extra work?',
      choices: [
        { id: 'a', text: 'Interfaces can only be used in controllers.' },
        { id: 'b', text: 'Nest forbids interfaces for security reasons.' },
        { id: 'c', text: 'Interfaces are erased at compile time, so the container needs an explicit token (a Symbol or string) registered as a provider and referenced with @Inject(TOKEN).' },
        { id: 'd', text: 'Interfaces are injected automatically, but only when they are exported with export default.' },
      ],
      correctChoiceId: 'c',
      explanation:
        'Runtime metadata for an interface is just Object, so there is nothing to match. Register the implementation under a token (useClass, useValue or useFactory) and inject it with @Inject; abstract classes can also act as both type and token.',
    },
    {
      id: 'en-q13',
      prompt: 'A caller presents a valid token for an employee, but the endpoint is restricted to admins. Which response is correct?',
      choices: [
        { id: 'a', text: '401 Unauthorized with WWW-Authenticate, because the role is insufficient.' },
        { id: 'b', text: '403 Forbidden, because the caller is authenticated but not permitted.' },
        { id: 'c', text: '400 Bad Request, because the token is not suitable for the endpoint.' },
        { id: 'd', text: '200 OK with an empty list, to avoid revealing the endpoint exists.' },
      ],
      correctChoiceId: 'b',
      explanation:
        '401 means the identity is missing or invalid; 403 means the identity is known but lacks permission. Frontends rely on the difference: 401 triggers refresh or login, 403 shows a "not allowed" message.',
    },
    {
      id: 'en-q14',
      prompt: 'Which approach is appropriate for storing user passwords?',
      choices: [
        { id: 'a', text: 'A slow, salted password hash such as argon2id, scrypt or bcrypt, verified with a constant-time comparison.' },
        { id: 'b', text: 'Plain SHA-256 of the password, because it is a standard cryptographic hash.' },
        { id: 'c', text: 'Reversible AES encryption so that support staff can recover forgotten passwords.' },
        { id: 'd', text: 'Base64 encoding combined with a long database column.' },
      ],
      correctChoiceId: 'a',
      explanation:
        'Password hashes must be one-way, salted and deliberately expensive so that a leaked table is costly to brute-force. Fast hashes can be tested at billions of guesses per second, encryption is reversible, and Base64 is only an encoding.',
    },
    {
      id: 'en-q15',
      prompt: 'Which setup makes Express API integration tests reliable and independent?',
      choices: [
        { id: 'a', text: 'One global app instance listening on port 3000, shared by all test files, with tests ordered so that later ones reuse earlier data.' },
        { id: 'b', text: 'Mocking the Express router so that no real HTTP request is ever made.' },
        { id: 'c', text: 'Using real third-party services and real clocks so that the tests resemble production.' },
        { id: 'd', text: 'Building the app from a factory per test, listening on port 0, injecting fake dependencies and clocks, and closing the server afterwards.' },
      ],
      correctChoiceId: 'd',
      explanation:
        'A fresh app with injected dependencies avoids leaked state, port 0 avoids conflicts and allows parallelism, fake clocks and services remove nondeterminism, and closing the server prevents hanging test processes.',
    },
  ],
} satisfies Quiz;
