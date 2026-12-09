import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Explain inversion of control and dependency injection, the problems they solve (coupling, untestable code, scattered object creation) and how they relate to the manual composition root from Day 12.`,
    `Describe how a DI container works by building a small one: tokens, provider definitions, recursive resolution, singleton caching, and detection of missing and circular dependencies.`,
    `Declare Nest providers with @Injectable, constructor injection and the module providers list, and explain how emitDecoratorMetadata gives the container the parameter types.`,
    `Use custom providers (useClass, useValue, useFactory, useExisting) and injection tokens, and explain why interfaces cannot be tokens and how @Inject with a Symbol or string solves it.`,
    `Choose a provider scope (default singleton, REQUEST, TRANSIENT), predict scope bubbling, and understand the performance and design costs of non-singleton scopes.`,
    `Use async factory providers and lifecycle hooks (onModuleInit, onModuleDestroy, onApplicationShutdown) for connection setup and clean shutdown.`,
    `Replace providers in tests with Test.createTestingModule().overrideProvider() and explain why constructor injection makes this possible without monkey patching.`,
    `Recognize DI anti-patterns (service locator, circular dependencies, too many constructor parameters, hidden global state) and compare Nest DI with React context and Angular.`,
  ],
  sections: [
    {
      id: 'why-di',
      title: `Why dependency injection exists`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Consider a service that needs a repository, a clock and a mailer. The direct approach creates what it needs: this.repo = new PostgresEmployeesRepository(new Pool(...)). That line quietly couples the service to Postgres, to one connection configuration, and to a specific class. You cannot test the business rule without a database, you cannot reuse the service with another storage, and every consumer that needs a repository repeats the construction (and probably builds a second connection pool). Inversion of control flips the relationship: the service declares what it needs (an EmployeesRepository, a clock) and something else supplies it. Dependency injection is the technique of passing those collaborators in, usually through the constructor. Day 12 did this by hand with a composition root; a DI container automates the same job: it knows how to build every provider, in the right order, once.`,
        },
        {
          kind: 'list',
          items: [
            `Testability: a unit test supplies a fake repository and a fixed clock through the same constructor the production code uses. No monkey patching of module imports, no global mocks.`,
            `Substitutability: swap implementations by configuration, such as an SMTP mailer in production, a console mailer in development and an in-memory mailer in tests, without touching the code that sends mail.`,
            `Single construction: expensive or stateful objects (connection pools, caches, HTTP clients) are created once and shared, instead of being constructed in several places by accident.`,
            `Explicit dependencies: a constructor signature is documentation. A class with eight parameters announces that it has too many responsibilities, which is feedback that a hidden import never gives.`,
            `Lifecycle control: the container knows when providers are created and destroyed and can run initialization (open connections) and shutdown (drain, close) in dependency order.`,
          ],
        },
        {
          kind: 'paragraph',
          text: `Frontend comparison: React context and Vue provide/inject are the same idea in a UI tree: a component asks for a value (the theme, the router, a QueryClient) and a provider higher up supplies it, so components do not construct or import concrete dependencies directly, and tests wrap a component in a different provider. Angular formalized this with a real injector, and NestJS copied it. The differences: Nest providers are resolved once at startup for the whole application graph (they are mostly singletons), while React providers are created per component tree and can change with renders; and Nest resolves by type or token at the class level through decorators, not through hooks.`,
        },
      ],
    },
    {
      id: 'toy-container',
      title: `Build a tiny container to see the mechanism`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Nest's container is much more sophisticated, but its core is small enough to write in a few dozen lines. A token identifies a provider. A provider definition lists its dependencies (tokens) and a factory that builds it from them. resolve(token) is recursive: it returns a cached instance if one exists, otherwise it resolves each dependency first (depth-first), calls the factory and caches the result, which gives singleton behavior and a natural construction order. Tracking the path of tokens being resolved detects circular dependencies (A needs B needs A), and a missing definition produces an error that names the consumer. Nest does exactly this, except that dependencies come from decorator metadata instead of an explicit list, and providers are grouped in modules with visibility rules.`,
        },
        {
          kind: 'code',
          example: {
            title: `A minimal DI container (container.ts)`,
            language: 'typescript',
            code: `type Token = string;

interface ProviderDefinition {
  deps: Token[];
  factory: (...deps: any[]) => unknown;
}

class Container {
  private definitions = new Map<Token, ProviderDefinition>();
  private instances = new Map<Token, unknown>();

  register(token: Token, deps: Token[], factory: (...deps: any[]) => unknown): void {
    this.definitions.set(token, { deps, factory });
  }

  resolve<T>(token: Token, path: Token[] = []): T {
    if (this.instances.has(token)) return this.instances.get(token) as T; // singleton cache
    const definition = this.definitions.get(token);
    if (!definition) {
      throw new Error('No provider for ' + token + (path.length > 0 ? ' (required by ' + path[path.length - 1] + ')' : ''));
    }
    if (path.includes(token)) throw new Error('Circular dependency: ' + [...path, token].join(' -> '));
    const args = definition.deps.map((dep) => this.resolve(dep, [...path, token]));
    const instance = definition.factory(...args);
    this.instances.set(token, instance);
    return instance as T;
  }
}

const created: string[] = [];

class Config {
  dbUrl = 'postgres://localhost/hr';
  constructor() {
    created.push('Config');
  }
}
class Database {
  constructor(readonly config: Config) {
    created.push('Database');
  }
}
class EmployeesRepository {
  constructor(readonly db: Database) {
    created.push('EmployeesRepository');
  }
}
class EmployeesService {
  constructor(readonly repo: EmployeesRepository, readonly now: () => Date) {
    created.push('EmployeesService');
  }
}
class ReportsService {
  constructor(readonly repo: EmployeesRepository) {
    created.push('ReportsService');
  }
}

const container = new Container();
container.register('Config', [], () => new Config());
container.register('Database', ['Config'], (config: Config) => new Database(config));
container.register('EmployeesRepository', ['Database'], (db: Database) => new EmployeesRepository(db));
container.register('Clock', [], () => () => new Date('2026-03-01T10:00:00Z'));
container.register('EmployeesService', ['EmployeesRepository', 'Clock'], (repo: EmployeesRepository, now: () => Date) => new EmployeesService(repo, now));
container.register('ReportsService', ['EmployeesRepository'], (repo: EmployeesRepository) => new ReportsService(repo));

const service = container.resolve<EmployeesService>('EmployeesService');
const reports = container.resolve<ReportsService>('ReportsService');
console.log('creation order: ' + created.join(', '));
console.log('same EmployeesService instance: ' + (container.resolve('EmployeesService') === service));
console.log('shared repository: ' + (service.repo === reports.repo));

container.register('NotifyService', ['Mailer'], () => ({}));
try {
  container.resolve('NotifyService');
} catch (error) {
  console.log('missing: ' + (error as Error).message);
}

container.register('A', ['B'], () => ({}));
container.register('B', ['A'], () => ({}));
try {
  container.resolve('A');
} catch (error) {
  console.log('cycle: ' + (error as Error).message);
}`,
            expectedOutput: `creation order: Config, Database, EmployeesRepository, EmployeesService, ReportsService
same EmployeesService instance: true
shared repository: true
missing: No provider for Mailer (required by NotifyService)
cycle: Circular dependency: A -> B -> A`,
          },
        },
        {
          kind: 'list',
          items: [
            `Construction order follows the dependency graph, not registration order: Config, Database and the repository are built because EmployeesService needed them. Nothing is built that nobody asks for (here), whereas Nest eagerly instantiates every provider at startup so errors surface at boot.`,
            `Caching by token gives singleton scope: both services share one repository, and so one database connection. This is the property that prevents "every request creates a new pool" bugs.`,
            `Failure modes are structural errors detected before the application serves traffic: a missing provider and a cycle both fail resolution immediately. Nest reports the same classes of errors at startup, with a message that names the consumer and the missing token.`,
            `What Nest adds: reading dependency lists from constructor metadata (design:paramtypes) so you do not repeat them; modules that restrict which providers are visible; scopes beyond singleton; lifecycle hooks; async providers; and dynamic modules for configurable libraries.`,
          ],
        },
      ],
    },
    {
      id: 'nest-providers',
      title: `Providers in NestJS: classes, tokens and custom providers`,
      blocks: [
        {
          kind: 'paragraph',
          text: `The simplest provider is a class marked @Injectable() and listed in a module's providers array. When another class declares it as a constructor parameter (constructor(private readonly tasks: TasksService)), Nest reads the parameter's type from the emitted metadata and injects the singleton instance. The class itself is the token. This shorthand is equivalent to { provide: TasksService, useClass: TasksService }, and the long form unlocks the rest: useClass supplies a different implementation for the same token, useValue supplies a ready object or function (a config object, a clock, a fake in tests), useFactory runs a function (optionally async, optionally with other providers injected through the inject array) to build the value, and useExisting creates an alias to an existing provider.`,
        },
        {
          kind: 'paragraph',
          text: `Interfaces and types are erased at compile time, so there is nothing for the container to look up when a constructor parameter is typed as an interface (TasksRepository). The solution is an explicit token, usually a Symbol or a string constant, used both when registering (provide: TASKS_REPOSITORY) and when injecting (@Inject(TASKS_REPOSITORY)). The interface still gives you compile-time checking of the implementation, while the token gives the container something to match at runtime. Abstract classes work as both a type and a token, an alternative some teams prefer. The next example combines all of these in a tasks feature: an interface-typed repository behind a token, a config object from a factory, a clock as a value provider, and an async connection provider with lifecycle hooks; it counts constructions to prove that the service is a singleton.`,
        },
        {
          kind: 'code',
          example: {
            title: `tasks.module.ts (library) + tasks-demo.ts (HTTP entry)`,
            language: 'typescript',
            code: `/* ========== tasks.module.ts (exports only; importing this file starts no Nest app) ========== */
import 'reflect-metadata';
import { Body, ConflictException, Controller, Get, Inject, Injectable, Module, Post } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { setTimeout as sleep } from 'node:timers/promises';

export interface Task {
  id: number;
  title: string;
  createdAt: string;
}

export interface TasksRepository {
  all(): Task[];
  add(title: string, createdAt: string): Task;
}

export const TASKS_REPOSITORY = Symbol('TASKS_REPOSITORY');
export const APP_CONFIG = 'APP_CONFIG';
export const CLOCK = 'CLOCK';
export const DATABASE = 'DATABASE';

export const events: string[] = [];

@Injectable()
export class InMemoryTasksRepository implements TasksRepository {
  private tasks: Task[] = [];
  all(): Task[] {
    return [...this.tasks];
  }
  add(title: string, createdAt: string): Task {
    const task: Task = { id: this.tasks.length + 1, title, createdAt };
    this.tasks.push(task);
    return task;
  }
}

@Injectable()
export class TasksService implements OnModuleInit, OnModuleDestroy {
  static instances = 0;

  constructor(
    @Inject(TASKS_REPOSITORY) private readonly repo: TasksRepository,
    @Inject(APP_CONFIG) private readonly config: { maxTasks: number },
    @Inject(CLOCK) private readonly now: () => Date,
  ) {
    TasksService.instances += 1;
  }

  onModuleInit(): void {
    events.push('TasksService.onModuleInit');
  }
  onModuleDestroy(): void {
    events.push('TasksService.onModuleDestroy');
  }

  list(): Task[] {
    return this.repo.all();
  }
  create(title: string): Task {
    if (this.repo.all().length >= this.config.maxTasks) {
      throw new ConflictException('Task limit of ' + this.config.maxTasks + ' reached');
    }
    return this.repo.add(title, this.now().toISOString());
  }
}

@Controller('tasks')
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  @Get()
  list() {
    return this.tasks.list();
  }

  @Post()
  create(@Body() body: { title: string }) {
    return this.tasks.create(body.title);
  }
}

@Module({
  controllers: [TasksController],
  providers: [
    TasksService, // shorthand for { provide: TasksService, useClass: TasksService }
    { provide: TASKS_REPOSITORY, useClass: InMemoryTasksRepository },
    { provide: APP_CONFIG, useFactory: () => ({ maxTasks: 2 }) },
    { provide: CLOCK, useValue: () => new Date('2026-03-01T10:00:00Z') },
    {
      provide: DATABASE,
      useFactory: async () => {
        await sleep(10); // pretend to open a connection; Nest waits for async factories
        events.push('db connected');
        return { connected: true };
      },
    },
  ],
  exports: [TasksService, TASKS_REPOSITORY, CLOCK],
})
export class TasksModule {}

/* ========== tasks-demo.ts (run this file; tests import tasks.module.ts with no HTTP) ========== */
import { NestFactory } from '@nestjs/core';
import type { AddressInfo } from 'node:net';
import { TasksModule, TasksService, events } from './tasks.module.js';

const app = await NestFactory.create(TasksModule, { logger: false });
await app.listen(0, '127.0.0.1');
const base = 'http://127.0.0.1:' + (app.getHttpServer().address() as AddressInfo).port;

async function call(method: string, path: string, body?: unknown): Promise<void> {
  const response = await fetch(base + path, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  console.log(method + ' ' + path + ' -> ' + response.status + ' ' + (await response.text()));
}

await call('POST', '/tasks', { title: 'First' });
await call('POST', '/tasks', { title: 'Second' });
await call('POST', '/tasks', { title: 'Third' });
await call('GET', '/tasks');
await app.close();
console.log('lifecycle: ' + events.join(' | '));
console.log('TasksService instances: ' + TasksService.instances);`,
            expectedOutput: `POST /tasks -> 201 {"id":1,"title":"First","createdAt":"2026-03-01T10:00:00.000Z"}
POST /tasks -> 201 {"id":2,"title":"Second","createdAt":"2026-03-01T10:00:00.000Z"}
POST /tasks -> 409 {"message":"Task limit of 2 reached","error":"Conflict","statusCode":409}
GET /tasks -> 200 [{"id":1,"title":"First","createdAt":"2026-03-01T10:00:00.000Z"},{"id":2,"title":"Second","createdAt":"2026-03-01T10:00:00.000Z"}]
lifecycle: db connected | TasksService.onModuleInit | TasksService.onModuleDestroy
TasksService instances: 1`,
          },
        },
        {
          kind: 'list',
          items: [
            `Four requests, one TasksService: the instance count proves the default singleton scope. Controllers are singletons too, and so is the in-memory repository, which is why its array survives between requests (and why a real repository must not keep per-request state in fields).`,
            `The service depends on the TasksRepository interface through the TASKS_REPOSITORY token. Swapping InMemoryTasksRepository for a Postgres implementation is a one-line change in the providers array; no consumer changes. useClass can also choose by environment: useClass: process.env.NODE_ENV === "test" ? FakeRepo : PgRepo.`,
            `useFactory with inject: [ConfigService] lets you build a provider from other providers (for example a pool from a configuration object). The async factory shows that Nest waits for asynchronous setup before the application starts accepting requests, so a failing connection prevents startup instead of failing at the first query.`,
            `Lifecycle hooks: onModuleInit runs after the module's providers are resolved, useful for warming caches or validating configuration; onModuleDestroy, beforeApplicationShutdown and onApplicationShutdown run on app.close() or, with app.enableShutdownHooks(), on SIGTERM and SIGINT. Closing pools and flushing queues here replaces the manual shutdown sequence from Day 7.`,
            `exports lists the tokens other modules may inject. A symbol token must be exported by the same value if consumers need it; sharing the constant from one file keeps the token identical everywhere.`,
          ],
        },
      ],
    },
    {
      id: 'scopes-and-testing',
      title: `Scopes, overriding providers in tests, and anti-patterns`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Scopes define how long an instance lives. DEFAULT (singleton): one instance for the whole application, created at startup. REQUEST: a new instance for every incoming request, destroyed after the response, useful when a provider must carry per-request data such as the tenant or the authenticated user. TRANSIENT: a new instance for each consumer that injects it, useful for stateful helpers that must not be shared (a per-class logger with its own context). Scope bubbles up: a controller or provider that injects a REQUEST-scoped provider becomes request-scoped itself, because it cannot be shared across requests, and so does everything above it in the chain. A single request-scoped provider at the bottom of a dependency tree can therefore turn half of your graph into per-request construction, which costs allocation and defeats startup validation benefits.`,
        },
        {
          kind: 'code',
          example: {
            title: `Request scope creates an instance per request and bubbles up (scope.ts)`,
            language: 'typescript',
            code: `import 'reflect-metadata';
import { Controller, Get, Injectable, Module, Scope } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { AddressInfo } from 'node:net';

let constructed = 0;

@Injectable({ scope: Scope.REQUEST })
class RequestContext {
  readonly id = ++constructed;
}

@Controller('ctx')
class CtxController {
  // Injecting a request-scoped provider makes this controller request-scoped too (scope bubbling)
  constructor(private readonly context: RequestContext) {}

  @Get()
  read() {
    return { requestContext: this.context.id };
  }
}

@Module({ controllers: [CtxController], providers: [RequestContext] })
class AppModule {}

const app = await NestFactory.create(AppModule, { logger: false });
await app.listen(0, '127.0.0.1');
const port = (app.getHttpServer().address() as AddressInfo).port;
for (let i = 0; i < 3; i += 1) {
  const response = await fetch('http://127.0.0.1:' + port + '/ctx');
  console.log('request ' + (i + 1) + ' -> ' + (await response.text()));
}
console.log('instances constructed: ' + constructed);
await app.close();`,
            expectedOutput: `request 1 -> {"requestContext":1}
request 2 -> {"requestContext":2}
request 3 -> {"requestContext":3}
instances constructed: 3`,
          },
        },
        {
          kind: 'list',
          items: [
            `Prefer singletons and pass request data as method arguments, or use AsyncLocalStorage (the nestjs-cls package wraps it) when deep code needs ambient request context such as a request id or tenant (Day 27). Reserve REQUEST scope for providers that truly cannot be expressed otherwise, and measure the cost.`,
            `Never store request-specific data in a singleton's fields. A singleton service with this.currentUser = user is shared by all concurrent requests, and users will see each other's data. This is the Nest equivalent of the module-level variable bug from Day 9.`,
            `Service locator anti-pattern: injecting ModuleRef and calling moduleRef.get(Something) inside methods hides dependencies from the constructor and from the container's startup validation. Legitimate uses exist (resolving dynamic strategies), but a constructor parameter is almost always better.`,
            `Circular dependencies (A injects B and B injects A) cause undefined injections or startup failures. forwardRef(() => B) is a workaround, but the real fix is to extract the shared behavior into a third provider, invert one dependency with an interface, or communicate by events.`,
            `Too many constructor parameters (more than four or five) suggest a class that does too much. DI makes this visible; split the class instead of hiding the problem with a "context" bag.`,
          ],
        },
        {
          kind: 'paragraph',
          text: `The most practical benefit of constructor injection is test substitution. @nestjs/testing builds a module exactly as the application would, but lets you override providers before compiling. Overriding replaces the registration, so every class that depends on the token receives the substitute and none of the production code changes. Because tasks.module.ts exports definitions only (the listen loop lives in tasks-demo.ts), importing the module into a test does not start a server or print HTTP traffic. The test below swaps the repository for a fake that records writes and the clock for a different date, then gets the real TasksService from the container and calls it directly, with no HTTP involved. Day 17 expands this into controller and end-to-end tests with supertest.`,
        },
        {
          kind: 'code',
          example: {
            title: `Override providers in a testing module (tasks.test.ts)`,
            language: 'typescript',
            code: `import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { CLOCK, TASKS_REPOSITORY, TasksModule, TasksService } from './tasks.module.js'; // from the previous example
import type { Task, TasksRepository } from './tasks.module.js';

const stored: Task[] = [];
const fakeRepository: TasksRepository = {
  all: () => [...stored],
  add: (title, createdAt) => {
    const task: Task = { id: 100 + stored.length, title, createdAt };
    stored.push(task);
    return task;
  },
};

const moduleRef = await Test.createTestingModule({ imports: [TasksModule] })
  .overrideProvider(TASKS_REPOSITORY)
  .useValue(fakeRepository)
  .overrideProvider(CLOCK)
  .useValue(() => new Date('2030-01-01T00:00:00Z'))
  .compile();

const service = moduleRef.get(TasksService);
const created = service.create('From fake');

console.log('created: ' + JSON.stringify(created));
console.log('fake saw titles: ' + stored.map((task) => task.title).join(', '));
await moduleRef.close();`,
            expectedOutput: `created: {"id":100,"title":"From fake","createdAt":"2030-01-01T00:00:00.000Z"}
fake saw titles: From fake`,
          },
        },
        {
          kind: 'paragraph',
          text: `Real-world configuration pattern: do not read process.env inside services. Create a configuration provider (ConfigModule from @nestjs/config, validated at startup, Day 26) and inject it; factories can then build clients from it (inject: [ConfigService]). In the HR project every external resource is a provider: the Postgres pool, the clock, the password hasher and the JWT signer, so each can be replaced in tests and every class announces its needs in its constructor.`,
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-14-ex1',
      prompt: `Diagnose each startup failure: (a) "Nest can't resolve dependencies of the TasksService (?)" although TasksRepository is listed in providers; (b) the same message mentioning TASKS_REPOSITORY at index [0] where the module imports another module that provides it; (c) a constructor parameter typed as an interface with no @Inject; (d) a request-scoped provider causing every endpoint to be slow.`,
      solution: {
        explanation: `(a) A question mark means the container has no type metadata for the parameter: the code ran through a tool that does not emit decorator metadata (tsx, Vite, esbuild) or emitDecoratorMetadata is disabled, or the parameter type is an interface or a type imported with import type. Fix the build tool or add an explicit @Inject token. (b) The provider exists in another module but is not visible: the importing module must list that module in imports, and the providing module must export the token. Visibility, not existence, is what the container checks. (c) Interfaces are erased, so the container sees Object. Register a token (a Symbol or string constant, or an abstract class) and use @Inject(TOKEN) on the parameter. (d) Scope bubbling: the request-scoped provider turned every class that depends on it, including controllers, into per-request instances that are rebuilt on each call. Remove the request scope by passing the request data as arguments or by using AsyncLocalStorage, and keep only the truly per-request provider request-scoped.`,
      },
    },
    {
      id: 'day-14-ex2',
      prompt: `Extend the toy container with a "transient" lifetime: providers registered as transient are built fresh on every resolve (including when injected into different consumers), while singletons stay cached. Show that two services injecting a transient logger get different logger instances but share a singleton repository.`,
      solution: {
        explanation: `The container needs one more field on the definition, a scope flag, and the cache lookup applies only to singletons. Dependencies are still resolved recursively, so a transient logger injected into two services is constructed twice, while the shared repository is constructed once. This mirrors Nest's TRANSIENT scope, and it also shows why a singleton that depends on a transient provider effectively freezes that transient dependency for its lifetime: the singleton asks for it once at construction. Transient providers are appropriate for stateful helpers that carry per-consumer context (a logger labelled with the name of the class that uses it), not for expensive resources.`,
        example: {
          title: `Singleton versus transient lifetimes`,
          language: 'typescript',
          code: `type Scope = 'singleton' | 'transient';
interface Definition {
  deps: string[];
  scope: Scope;
  factory: (...deps: any[]) => unknown;
}

class Container {
  private definitions = new Map<string, Definition>();
  private singletons = new Map<string, unknown>();

  register(token: string, scope: Scope, deps: string[], factory: (...deps: any[]) => unknown): void {
    this.definitions.set(token, { deps, scope, factory });
  }

  resolve<T>(token: string): T {
    const definition = this.definitions.get(token);
    if (!definition) throw new Error('No provider for ' + token);
    if (definition.scope === 'singleton' && this.singletons.has(token)) return this.singletons.get(token) as T;
    const instance = definition.factory(...definition.deps.map((dep) => this.resolve(dep)));
    if (definition.scope === 'singleton') this.singletons.set(token, instance);
    return instance as T;
  }
}

let loggers = 0;
let repositories = 0;
class Logger {
  id = ++loggers;
}
class Repository {
  id = ++repositories;
}

const container = new Container();
container.register('Logger', 'transient', [], () => new Logger());
container.register('Repository', 'singleton', [], () => new Repository());
container.register('EmployeesService', 'singleton', ['Logger', 'Repository'], (logger: Logger, repo: Repository) => ({ logger, repo }));
container.register('LeaveService', 'singleton', ['Logger', 'Repository'], (logger: Logger, repo: Repository) => ({ logger, repo }));

const employees = container.resolve<{ logger: Logger; repo: Repository }>('EmployeesService');
const leave = container.resolve<{ logger: Logger; repo: Repository }>('LeaveService');
console.log('logger ids: ' + employees.logger.id + ' and ' + leave.logger.id);
console.log('repository shared: ' + (employees.repo === leave.repo) + ' (constructed ' + repositories + ' time)');`,
          expectedOutput: `logger ids: 1 and 2
repository shared: true (constructed 1 time)`,
        },
      },
    },
    {
      id: 'day-14-ex3',
      prompt: `Write a Nest factory provider that chooses a Mailer implementation from configuration: a ConsoleMailer when config.mode is "development" and an SmtpMailer otherwise. Inject the config provider into the factory with the inject option, and show the chosen class by resolving the token from an application context.`,
      solution: {
        explanation: `A factory provider is the right tool when construction depends on runtime values or on other providers. The inject array lists tokens whose values are passed to the factory in order; because the config provider is a dependency of the factory provider, the container resolves it first. NestFactory.createApplicationContext boots the DI container without an HTTP server, which suits scripts, CLIs, queue workers and migrations that reuse your providers. app.get(MAILER) fetches the instance. Consumers inject the MAILER token (typed by a Mailer interface) and never learn which implementation they receive, so the choice is made in one place. Fail loudly on unsupported modes inside the factory so a configuration typo prevents startup.`,
        example: {
          title: `useFactory with inject, resolved from an application context`,
          language: 'typescript',
          code: `import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

interface Mailer {
  send(to: string, subject: string): string;
}
class ConsoleMailer implements Mailer {
  send(to: string, subject: string): string {
    return 'console: ' + to + ' <- ' + subject;
  }
}
class SmtpMailer implements Mailer {
  send(to: string, subject: string): string {
    return 'smtp: ' + to + ' <- ' + subject;
  }
}

const CONFIG = 'CONFIG';
const MAILER = 'MAILER';

function createModule(mode: 'development' | 'production') {
  @Module({
    providers: [
      { provide: CONFIG, useValue: { mode } },
      {
        provide: MAILER,
        useFactory: (config: { mode: string }): Mailer => (config.mode === 'development' ? new ConsoleMailer() : new SmtpMailer()),
        inject: [CONFIG],
      },
    ],
  })
  class ConfiguredModule {}
  return ConfiguredModule;
}

for (const mode of ['development', 'production'] as const) {
  const context = await NestFactory.createApplicationContext(createModule(mode), { logger: false });
  const mailer = context.get<Mailer>(MAILER);
  console.log(mode + ' -> ' + mailer.constructor.name + ': ' + mailer.send('ada@example.com', 'Welcome'));
  await context.close();
}`,
          expectedOutput: `development -> ConsoleMailer: console: ada@example.com <- Welcome
production -> SmtpMailer: smtp: ada@example.com <- Welcome`,
        },
      },
    },
    {
      id: 'day-14-ex4',
      prompt: `EmployeesService injects LeaveService to read balances and LeaveService injects EmployeesService to validate employees. Nest fails at startup or injects undefined. Explain the problem and propose two designs that remove the cycle without forwardRef.`,
      solution: {
        explanation: `A circular dependency means neither provider can be constructed first, because each needs the other as a constructor argument; Nest either reports it at startup or hands one of them an undefined reference when files import each other in a cycle. forwardRef() only postpones resolution and keeps the design flaw, since the two classes still know too much about each other. Design one: extract the shared concern into a third provider both depend on, for example an EmployeeDirectory (read-only lookups) or BalanceCalculator, so the arrows point from both services to the new provider and no cycle remains. Design two: invert one direction with an interface or events. LeaveService depends on a small EmployeeLookup interface (findById) that EmployeesService implements, but EmployeesService does not depend on LeaveService; when the employee data needs leave information (balance on the profile), the aggregation moves up to a query or facade service that depends on both. A cycle is usually evidence that two concepts are tangled, so resolving it improves the model rather than just the wiring.`,
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Injecting an interface by type (constructor(private repo: TasksRepository)) and expecting Nest to find the implementation.`,
      correction: `Interfaces do not exist at runtime. Register a token (Symbol, string constant or abstract class) and inject it with @Inject(TOKEN).`,
    },
    {
      mistake: `Storing per-request data (current user, tenant, request id) in fields of a singleton provider or controller.`,
      correction: `Pass the data as method arguments, or use AsyncLocalStorage, or a request-scoped provider only where unavoidable. Singletons are shared by all concurrent requests.`,
    },
    {
      mistake: `Using REQUEST scope casually, not realizing that it bubbles up the dependency chain and recreates controllers and services on every request.`,
      correction: `Keep providers singleton by default, limit request-scoped providers to a leaf if needed, and measure the overhead.`,
    },
    {
      mistake: `Listing the same provider class in several modules' providers arrays to avoid imports, creating separate instances with separate state (several connection pools).`,
      correction: `Provide it once, export it, and import that module wherever it is needed so everyone shares one instance.`,
    },
    {
      mistake: `Resolving dependencies lazily with moduleRef.get() or global singletons inside methods, hiding what a class needs.`,
      correction: `Declare dependencies in the constructor. Reserve ModuleRef for genuinely dynamic cases such as strategy lookup by name.`,
    },
    {
      mistake: `Reading process.env directly inside services and constructors, which makes configuration implicit and tests dependent on the environment.`,
      correction: `Inject a validated configuration provider (ConfigService or a value provider) and build clients with factory providers.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-14-q1',
      topic: 'express-and-nest',
      question: `What is dependency injection and what are its benefits in a Node backend?`,
      answer: `Dependency injection is a design technique where a class receives its collaborators (repositories, clients, clocks, configuration) from the outside, typically through its constructor, instead of creating or importing concrete ones. The consumer depends on an abstraction, and a composition root or container decides which implementation to supply. Benefits: unit tests inject fakes (an in-memory repository, a fixed clock) without patching imports; implementations are swappable (Postgres versus in-memory, SMTP versus console mailer); expensive resources such as pools are created once and shared; dependencies are explicit in constructors, which exposes classes that do too much; and lifecycle (startup, shutdown) can be managed centrally. In Node you can do it by hand with factories and a composition root, as in Express, or with a container such as NestJS, tsyringe or InversifyJS that builds the object graph automatically and adds scopes and lifecycle hooks. The trade-off of containers is added indirection and decorator metadata.`,
    },
    {
      id: 'day-14-q2',
      topic: 'express-and-nest',
      question: `How does NestJS dependency injection resolve a constructor parameter, and why do interfaces need injection tokens?`,
      answer: `Nest registers every provider of a module under a token, which for a class provider is the class itself. When it instantiates a provider or controller it reads the constructor's parameter types from the design:paramtypes metadata emitted by TypeScript (enabled by emitDecoratorMetadata, which only works when the class has a decorator) and looks up each type as a token in the module's visible providers: its own, those exported by imported modules and global ones. It resolves dependencies depth-first, caches singletons and fails at startup if a token is missing or the graph has a cycle. Interfaces and type aliases are erased by the compiler; the emitted metadata for such a parameter is just Object, so there is nothing to match. For those you register a provider under an explicit token (a Symbol, a string, or an abstract class) and inject it with @Inject(TOKEN). The interface still provides compile-time type safety for the implementation and the consumer.`,
    },
    {
      id: 'day-14-q3',
      topic: 'express-and-nest',
      question: `Explain the types of custom providers in Nest (useClass, useValue, useFactory, useExisting) and when to use each.`,
      answer: `useClass maps a token to a class the container instantiates, which allows choosing a different implementation for the same token (a real repository in production, a fake in tests, a different strategy per environment). useValue supplies a ready value: configuration objects, constants, a clock function, or a mock object in tests. useFactory supplies a function that creates the provider, can be async (Nest waits for the promise) and can receive other providers through the inject array, which is the standard way to build a database pool or client from a ConfigService and to choose an implementation from configuration. useExisting creates an alias to an already registered provider, useful for exposing the same instance under another token (for example an abstract interface token pointing at the concrete service). All of them are listed in a module's providers array, can be exported by token, and are singleton by default unless a scope is specified for class providers.`,
    },
    {
      id: 'day-14-q4',
      topic: 'express-and-nest',
      question: `What are provider scopes in Nest, and what is scope bubbling?`,
      answer: `The default scope is singleton: one instance per application, created at startup and shared by all requests. REQUEST scope creates a new instance for every incoming request and discards it afterwards, giving providers a place for per-request state. TRANSIENT scope creates a new instance for each consumer that injects it. Scope bubbles up the dependency chain: any provider or controller that depends on a request-scoped provider also becomes request-scoped, since a shared instance cannot hold a reference to something that differs per request. This can silently convert a large part of the graph into per-request construction, adding allocation cost and moving some failures from startup to runtime. Prefer singletons, pass request data explicitly, or use AsyncLocalStorage (for example via nestjs-cls) for ambient context. Singletons must never hold request-specific state in fields, because concurrent requests share them.`,
    },
    {
      id: 'day-14-q5',
      topic: 'express-and-nest',
      question: `How do you unit test a NestJS service that has dependencies, and what should be mocked?`,
      answer: `Because dependencies arrive through the constructor, there are two options. Construct the service directly with fakes (new TasksService(fakeRepo, config, clock)) for the fastest pure unit tests, or use Test.createTestingModule with the real module and overrideProvider(TOKEN).useValue(fake) to keep the wiring under test and substitute only the edges. Substitute what is slow, nondeterministic or external: repositories and database clients (preferably with an in-memory fake that behaves like the real one), the clock, id generators, mailers and HTTP clients. Do not mock the class under test or pure logic. Assert on behavior and results (returned values, state in the fake, errors thrown, what was not written) rather than on call sequences. Complement unit tests with integration tests of repositories against a real database and a few HTTP-level tests with supertest that include pipes, guards and filters (Day 17).`,
    },
  ],
} satisfies LessonContent;
