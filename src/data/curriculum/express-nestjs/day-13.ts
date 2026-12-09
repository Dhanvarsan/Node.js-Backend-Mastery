import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Explain what NestJS is (an opinionated framework that runs on Express or Fastify), what problems it solves compared with hand-assembled Express, and when its structure pays for itself.`,
    `Describe how decorators and reflect-metadata let Nest discover modules, controllers and routes at startup, and why emitDecoratorMetadata and a compiler that supports it are required.`,
    `Create a controller with route decorators (@Get, @Post, @Patch, @Delete), parameter decorators (@Param, @Query, @Body, @Headers) and response controls (@HttpCode, @Header, return values, thrown HttpExceptions).`,
    `Predict Nest's default behavior: status codes per method, automatic JSON serialization, the default error shape, and route matching order inside a controller.`,
    `Organize code into feature modules using the imports, controllers, providers and exports metadata, and explain how module boundaries limit what can be injected.`,
    `Use @Res() safely (including { passthrough: true }) and know why it bypasses Nest's response handling and interceptors.`,
    `Map Express concepts (app, Router, handler, middleware, error handler) to their NestJS counterparts and relate modules and decorators to Angular, which inspired the design.`,
  ],
  sections: [
    {
      id: 'why-nest',
      title: `Why NestJS: structure on top of Express`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Day 12 showed how to organize an Express application by hand: routes call services, services use repositories, and a composition root wires them. Doing this well requires discipline, and every team invents slightly different conventions. NestJS is a framework that encodes those conventions: controllers are the HTTP adapters, providers are the services and repositories, and modules group them into units with explicit boundaries. A built-in dependency injection container constructs the object graph for you (Day 14), and dedicated extension points (middleware, guards, interceptors, pipes, exception filters, Day 15) replace the ad hoc middleware order of Express. Nest does not replace Express: by default it runs on top of it (with the @nestjs/platform-express adapter), so req and res are the same objects you know, Express middleware still works, and the Node concerns from Module 1 still apply. A Fastify adapter is available when raw throughput matters.`,
        },
        {
          kind: 'list',
          items: [
            `Opinionated structure: feature modules, one controller per resource, providers for logic. A new developer can find the code for employees in employees/ because convention says so. The CLI (nest g resource employees) generates the pieces.`,
            `Written for TypeScript: decorators, interfaces and classes are first class, and DTO classes carry validation rules (class-validator) that the framework applies automatically via pipes.`,
            `Dependency injection: classes declare what they need in the constructor and Nest supplies it, which makes tests easy (override a provider) and replaces the createApp(deps) wiring of Day 12.`,
            `Batteries by convention: official packages for configuration (@nestjs/config), validation, OpenAPI documentation (@nestjs/swagger), testing (@nestjs/testing), JWT and Passport authentication, queues, caching, GraphQL, WebSockets and microservices with a consistent style.`,
            `Costs: more concepts to learn before you are productive, decorator and metadata "magic" that is harder to debug than plain functions, a heavier startup and a larger dependency tree, and conventions you must follow even when a small service does not need them. Express remains the better choice for small services, scripts and teams that want full control; Nest suits larger codebases and teams where uniform structure matters.`,
          ],
        },
        {
          kind: 'paragraph',
          text: `Frontend comparison: Nest was heavily inspired by Angular, so if you have used Angular the vocabulary is the same: modules, decorators, providers, dependency injection, pipes, guards, interceptors. If you come from React and Vue, think of the difference between a minimal library (React, Express: assemble your own architecture) and a full framework (Angular, Nest, Next.js: conventions included). A controller is like a route component that only handles one URL area; a module is like a feature folder with its own public API (the exports), and a provider is like a service or a context value that other pieces consume.`,
        },
      ],
    },
    {
      id: 'anatomy-and-metadata',
      title: `Anatomy of a Nest app and how decorators work`,
      blocks: [
        {
          kind: 'paragraph',
          text: `A minimal project has a main.ts that bootstraps the application with NestFactory.create(AppModule), and an AppModule that is the root of the module graph. A decorator is a function that runs when a class or method is defined and can attach metadata to it. Nest uses the reflect-metadata library so that @Controller("tasks") stores the path prefix on the class and @Get(":id") stores the method and path on the handler function. At startup the framework scans the module graph (starting at the root module and following imports), reads that metadata, instantiates providers, and registers a route on the underlying HTTP adapter for every controller method. In other words, a Nest application is an Express application whose routes were registered programmatically from annotations, instead of written as app.get calls.`,
        },
        {
          kind: 'list',
          items: [
            `Compiler requirements: Nest 10 and 11 use TypeScript's legacy decorators, so tsconfig needs "experimentalDecorators": true and "emitDecoratorMetadata": true. The second option makes the compiler emit design:paramtypes, which is how the container knows that a constructor parameter typed EmployeesService must receive that provider.`,
            `Tooling gotcha: esbuild-based runners (tsx, Vite) do not emit decorator metadata, so injection fails with "Nest can't resolve dependencies of the X (?)" even though the code is correct. Use nest start (tsc or SWC), ts-node with a tsconfig that enables metadata, or an SWC/ts-jest setup. This is the most common first-day error; the question mark in the message marks a parameter whose type metadata is missing.`,
            `Imports of classes used as types in decorated signatures must be value imports. With verbatimModuleSyntax or isolatedModules, writing import type { CreateTaskDto } makes the class vanish at runtime and validation silently does nothing, since the metadata refers to Object.`,
            `Start-up is the time Nest validates the module graph. A controller that needs a provider that is not visible in its module fails at boot (see the module example), not on the first request. That is an advantage over hand wiring: structural mistakes are caught immediately.`,
            `The usual layout per feature: tasks.module.ts, tasks.controller.ts, tasks.service.ts, dto/create-task.dto.ts, entities/task.entity.ts, and tasks.controller.spec.ts for tests. Nest does not require the names, but tools and teammates expect them.`,
          ],
        },
        {
          kind: 'paragraph',
          text: `The first example is the smallest complete application. It uses the plain NestFactory.create entry point, starts on an OS-assigned port so it can call itself, and shows three default behaviors: a returned string is sent as text/html, a returned object is serialized as JSON, and an unknown route yields Nest's standard 404 JSON (a different shape from Express's default HTML page). Install with npm install @nestjs/common @nestjs/core @nestjs/platform-express reflect-metadata rxjs.`,
        },
        {
          kind: 'code',
          example: {
            title: `The smallest Nest application (hello-nest.ts)`,
            language: 'typescript',
            code: `import 'reflect-metadata';
import { Controller, Get, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { AddressInfo } from 'node:net';

@Controller()
class AppController {
  @Get()
  hello(): string {
    return 'Hello Nest';
  }

  @Get('health')
  health() {
    return { status: 'ok' };
  }
}

@Module({ controllers: [AppController] })
class AppModule {}

const app = await NestFactory.create(AppModule, { logger: false });
await app.listen(0, '127.0.0.1');
const base = 'http://127.0.0.1:' + (app.getHttpServer().address() as AddressInfo).port;

for (const path of ['/', '/health', '/nope']) {
  const response = await fetch(base + path);
  console.log(path + ' -> ' + response.status + ' ' + response.headers.get('content-type') + ' ' + (await response.text()));
}
await app.close();`,
            expectedOutput: `/ -> 200 text/html; charset=utf-8 Hello Nest
/health -> 200 application/json; charset=utf-8 {"status":"ok"}
/nope -> 404 application/json; charset=utf-8 {"message":"Cannot GET /nope","error":"Not Found","statusCode":404}`,
          },
        },
        {
          kind: 'list',
          items: [
            `Handlers return values; Nest sends them. Objects and arrays become JSON, strings are sent as is, Promises and RxJS Observables are awaited, and undefined produces an empty body. Compare Express, where the handler must call res.json itself.`,
            `The app.close() call at the end triggers shutdown lifecycle hooks (Day 14). In production main.ts also calls app.enableShutdownHooks() so SIGTERM runs the graceful shutdown you wrote by hand on Day 7.`,
            `Because Nest sits on Express, the default 404 and error bodies are produced by Nest itself: { message, error, statusCode } is the framework's HttpException format, which you can replace with your own problem+json filter on Day 15.`,
          ],
        },
      ],
    },
    {
      id: 'controllers',
      title: `Controllers: routes, parameters and responses`,
      blocks: [
        {
          kind: 'paragraph',
          text: `A controller is a class marked with @Controller(prefix). Each method decorated with an HTTP-method decorator becomes a route whose path is the controller prefix plus the method path. Parameters are extracted with decorators rather than read from req: @Param("id") for path parameters, @Query("done") for query values (or @Query() for the whole object), @Body() for the parsed JSON body, @Headers("authorization") for headers. The decorator-based extraction is equivalent to req.params.id and so on, and the extracted values are still unvalidated strings until you add pipes (Day 15). ParseIntPipe, used below, is the smallest example: it converts a numeric string into a number or throws a 400 before the handler runs.`,
        },
        {
          kind: 'paragraph',
          text: `Defaults to remember: GET, PUT, PATCH and DELETE return 200 and POST returns 201 unless you add @HttpCode(n). Errors are signaled by throwing HttpException subclasses (NotFoundException, BadRequestException, ConflictException, UnauthorizedException, ForbiddenException, UnprocessableEntityException); Nest converts them to JSON with the right status. Any other thrown error becomes 500 Internal Server Error with the body { statusCode: 500, message: "Internal server error" }, and the real error is logged. Route order matters exactly as in Express: within a controller, a static route such as "stats" must be declared before ":id", because routes are registered in declaration order.`,
        },
        {
          kind: 'code',
          example: {
            title: `A tasks controller with parameter decorators and exceptions (tasks.ts)`,
            language: 'typescript',
            code: `import 'reflect-metadata';
import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Module, NotFoundException, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { AddressInfo } from 'node:net';

interface Task {
  id: number;
  title: string;
  done: boolean;
}

@Controller('tasks')
class TasksController {
  private tasks: Task[] = [
    { id: 1, title: 'Learn modules', done: true },
    { id: 2, title: 'Write a controller', done: false },
  ];
  private nextId = 3;

  @Get()
  list(@Query('done') done?: string) {
    const items = done === undefined ? this.tasks : this.tasks.filter((task) => String(task.done) === done);
    return { items };
  }

  // Declared before ':id', otherwise 'stats' would be treated as an id
  @Get('stats')
  stats() {
    return { total: this.tasks.length, done: this.tasks.filter((task) => task.done).length };
  }

  @Get(':id')
  one(@Param('id', ParseIntPipe) id: number) {
    const task = this.tasks.find((candidate) => candidate.id === id);
    if (!task) throw new NotFoundException('Task ' + id + ' not found');
    return task;
  }

  @Post() // 201 by default
  create(@Body() body: { title?: unknown }) {
    if (typeof body?.title !== 'string' || !body.title.trim()) throw new BadRequestException('title is required');
    const task: Task = { id: this.nextId++, title: body.title.trim(), done: false };
    this.tasks.push(task);
    return task;
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', ParseIntPipe) id: number): void {
    const index = this.tasks.findIndex((task) => task.id === id);
    if (index === -1) throw new NotFoundException('Task ' + id + ' not found');
    this.tasks.splice(index, 1);
  }
}

@Module({ controllers: [TasksController] })
class AppModule {}

const app = await NestFactory.create(AppModule, { logger: false });
app.setGlobalPrefix('api');
await app.listen(0, '127.0.0.1');
const base = 'http://127.0.0.1:' + (app.getHttpServer().address() as AddressInfo).port;

async function call(method: string, path: string, body?: unknown): Promise<void> {
  const response = await fetch(base + path, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  console.log(method + ' ' + path + ' -> ' + response.status + (text ? ' ' + text : ''));
}

await call('GET', '/api/tasks');
await call('GET', '/api/tasks?done=false');
await call('GET', '/api/tasks/stats');
await call('GET', '/api/tasks/2');
await call('GET', '/api/tasks/abc');
await call('GET', '/api/tasks/9');
await call('POST', '/api/tasks', { title: 'Ship it' });
await call('POST', '/api/tasks', {});
await call('DELETE', '/api/tasks/3');
await call('GET', '/nope');
await app.close();`,
            expectedOutput: `GET /api/tasks -> 200 {"items":[{"id":1,"title":"Learn modules","done":true},{"id":2,"title":"Write a controller","done":false}]}
GET /api/tasks?done=false -> 200 {"items":[{"id":2,"title":"Write a controller","done":false}]}
GET /api/tasks/stats -> 200 {"total":2,"done":1}
GET /api/tasks/2 -> 200 {"id":2,"title":"Write a controller","done":false}
GET /api/tasks/abc -> 400 {"message":"Validation failed (numeric string is expected)","error":"Bad Request","statusCode":400}
GET /api/tasks/9 -> 404 {"message":"Task 9 not found","error":"Not Found","statusCode":404}
POST /api/tasks -> 201 {"id":3,"title":"Ship it","done":false}
POST /api/tasks -> 400 {"message":"title is required","error":"Bad Request","statusCode":400}
DELETE /api/tasks/3 -> 204
GET /nope -> 404 {"message":"Cannot GET /nope","error":"Not Found","statusCode":404}`,
          },
        },
        {
          kind: 'list',
          items: [
            `setGlobalPrefix("api") prefixes every route, so the controller path "tasks" is served at /api/tasks. This replaces mounting an Express router at /api, and it is one place to change when you add versioning (app.enableVersioning).`,
            `The controller keeps its tasks in an instance field. A controller instance is created once (providers and controllers are singletons by default), so that state is shared by every request, which is acceptable only for this demo. Real data access goes to a provider (Day 14) and a database.`,
            `@Body() body typed as an inline type documents intent, but it is not validated; the explicit check inside create() stands in for the ValidationPipe and DTO classes you will add on Day 15. Do not read decorated parameters as proof of type safety.`,
            `Returning the task from create() yields a 201 with the JSON body. To add a Location header, use the @Header decorator for static values, or inject the response with @Res({ passthrough: true }) for dynamic ones (see below).`,
            `Throwing inside a handler, synchronously or asynchronously, is the idiomatic way to fail: the framework's exception layer catches it, so handlers need no next(err) and no try/catch for expected errors.`,
          ],
        },
        {
          kind: 'paragraph',
          text: `Most handlers should only use return values and decorators, which keeps them framework-neutral and testable by calling the method directly. When you must work with the raw response (setting a cookie, streaming a file), inject it with @Res(). Be careful: as soon as a handler declares @Res(), Nest assumes you will send the response yourself, and it no longer sends the returned value, and interceptors and automatic serialization are skipped. If you only want the response object to set headers or the status while still returning a value, use @Res({ passthrough: true }). The exercises demonstrate both forms. The same applies to @Req(): reading the request is harmless, but prefer the specific decorators so handlers stay platform-independent (Fastify's request object differs from Express's).`,
        },
      ],
    },
    {
      id: 'modules',
      title: `Modules: boundaries, imports and exports`,
      blocks: [
        {
          kind: 'paragraph',
          text: `A module is a class decorated with @Module({ imports, controllers, providers, exports }). It groups the pieces of one feature and declares its public surface. controllers lists the HTTP adapters that belong to the module; providers lists the injectable classes it creates; imports lists other modules whose exported providers this module may use; exports lists the providers this module makes available to modules that import it. Everything else stays private to the module. This is stricter than Express, where any file can import any other file: in Nest, even if EmployeesService exists and is imported in TypeScript, a class in another module cannot receive it by injection unless the module has been imported and the provider exported. The result is an explicit dependency graph of the application that the container validates at startup.`,
        },
        {
          kind: 'list',
          items: [
            `Feature modules: one per bounded context (EmployeesModule, DepartmentsModule, LeaveModule, AuthModule). Keep modules cohesive and avoid a giant AppModule with every controller listed.`,
            `Shared modules: a module that provides common utilities (a logger wrapper, a clock, a database connection) and exports them. Because modules are singletons, importing the same module from several places shares one instance of each provider.`,
            `Global modules (@Global()) make their exports visible everywhere without importing. Use sparingly, for infrastructure such as configuration; overuse hides dependencies and recreates the tangled graph that modules exist to prevent.`,
            `Dynamic modules take configuration at import time (ConfigModule.forRoot({ ... }), JwtModule.register({ ... })). They are how libraries expose options. You will consume them on Days 14 and 16 and rarely need to write one early on.`,
            `Circular imports between modules are a design smell. If A needs B and B needs A, extract the shared piece into a third module or use events. Nest offers forwardRef as an escape hatch, but it hides the problem.`,
            `Module boundaries are the unit for tests (Test.createTestingModule imports a module, Day 17) and for future extraction of a service: a clean module with a small export surface is easy to move into its own process.`,
          ],
        },
        {
          kind: 'paragraph',
          text: `The example builds two feature modules. EmployeesModule provides and exports EmployeesService. ReportsModule imports it and uses it in ReportsService. The second part of the program wires a deliberately broken variant that forgets the import: Nest refuses to start and the error explains which dependency could not be resolved and in which module context. The providers here use constructor injection with TypeScript parameter properties, previewed here and explained in depth on Day 14.`,
        },
        {
          kind: 'code',
          example: {
            title: `Module imports and exports, and a startup failure (modules.ts)`,
            language: 'typescript',
            code: `import 'reflect-metadata';
import { Controller, Get, Injectable, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { AddressInfo } from 'node:net';

@Injectable()
class EmployeesService {
  private names = ['Ada', 'Grace'];
  list(): string[] {
    return this.names;
  }
}

@Module({ providers: [EmployeesService], exports: [EmployeesService] })
class EmployeesModule {}

@Injectable()
class ReportsService {
  constructor(private readonly employees: EmployeesService) {}
  headcount(): number {
    return this.employees.list().length;
  }
}

@Controller('reports')
class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('headcount')
  headcount() {
    return { headcount: this.reports.headcount() };
  }
}

// Correct: imports the module that exports EmployeesService
@Module({ imports: [EmployeesModule], controllers: [ReportsController], providers: [ReportsService] })
class ReportsModule {}

// Broken: forgets the import, so EmployeesService is not visible here
@Module({ controllers: [ReportsController], providers: [ReportsService] })
class BrokenReportsModule {}

@Module({ imports: [ReportsModule] })
class AppModule {}

@Module({ imports: [BrokenReportsModule] })
class BrokenAppModule {}

const app = await NestFactory.create(AppModule, { logger: false });
await app.listen(0, '127.0.0.1');
const port = (app.getHttpServer().address() as AddressInfo).port;
const response = await fetch('http://127.0.0.1:' + port + '/reports/headcount');
console.log('GET /reports/headcount -> ' + response.status + ' ' + (await response.text()));
await app.close();

try {
  await NestFactory.create(BrokenAppModule, { logger: false, abortOnError: false });
} catch (error) {
  console.log('startup failed: ' + (error as Error).message.split('\\n')[0]);
}`,
            expectedOutput: `GET /reports/headcount -> 200 {"headcount":2}
startup failed: Nest can't resolve dependencies of the ReportsService (?). Please make sure that the argument EmployeesService at index [0] is available in the BrokenReportsModule context.`,
          },
        },
        {
          kind: 'list',
          items: [
            `The failure happens at startup, before any request, and names the missing dependency and module. By default Nest would also abort the process; abortOnError: false is used here only so the example can print the message. In real services you want a crash-at-boot for a wiring error: it must never reach production silently.`,
            `Without exports: [EmployeesService] the import alone is not enough. Exporting is a deliberate act of publishing a provider as part of the module's API. Keep export lists small and intentional.`,
            `Planning for the HR project (Module 5): AuthModule (login, guards), EmployeesModule, DepartmentsModule, LeaveModule (requests and approvals), AuditModule (history), plus a DatabaseModule and a ConfigModule that others import. LeaveModule imports EmployeesModule for lookups; none of the others imports LeaveModule, so dependencies point one way.`,
          ],
        },
      ],
    },
    {
      id: 'express-mapping',
      title: `Mapping Express concepts to Nest`,
      blocks: [
        {
          kind: 'list',
          items: [
            `express() application and app.listen: NestFactory.create(AppModule) and app.listen(port). Under the hood app.getHttpAdapter().getInstance() returns the Express app, if you need to register raw Express middleware or settings such as trust proxy.`,
            `express.Router mounted at a path: a @Controller("path") class. The router's route handlers: methods with @Get, @Post and so on.`,
            `req.params, req.query, req.body, req.headers: @Param, @Query, @Body, @Headers. The raw req and res: @Req and @Res (use sparingly).`,
            `res.status(201).json(body): return the body and rely on the default status (201 for POST) or @HttpCode. Header setters: @Header(name, value) or a passthrough @Res.`,
            `Middleware (app.use): Nest middleware classes or functions applied in a module's configure(consumer) method, plus the four dedicated mechanisms (guards, interceptors, pipes, filters) that replace many Express middleware roles with a fixed order (Day 15).`,
            `Error-handling middleware: exception filters, and the built-in HttpException hierarchy.`,
            `createApp(deps) and composition root: module metadata and the DI container; the root module is the composition root. Constructor injection replaces manual wiring, and Test.createTestingModule replaces hand-built fakes.`,
            `Request validation helpers (Zod middleware on Day 11): ValidationPipe with class-validator DTOs, or a custom pipe that wraps your Zod schemas (Day 15).`,
          ],
        },
        {
          kind: 'paragraph',
          text: `Real-world notes. Large Nest codebases keep controllers extremely thin, exactly as Day 12 recommended, because the framework makes it so easy to put everything in the controller that the temptation is stronger, not weaker. Prefer returning plain objects or DTO classes over writing to the response. Do not share mutable state in controllers or providers unless it is intentionally a cache (providers are singletons shared by all requests). And treat decorators as declarations: avoid putting logic in a custom decorator when a plain function would do, since tools cannot step through it as easily. The next lesson focuses on providers and the container, the other half of what makes Nest what it is.`,
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-13-ex1',
      prompt: `A Nest controller declares @Get(":id") above @Get("stats"). Requests to /items/stats fail with a 400 from ParseIntPipe (or are handled as if "stats" were an id). Explain the cause, fix it, and show both routes working.`,
      solution: {
        explanation: `Nest registers routes on the underlying Express router in declaration order, and Express matches the first route whose pattern fits. The pattern ":id" matches "stats" with id = "stats", so the param route handles the request: with ParseIntPipe that yields a 400 ("numeric string is expected"), without it the handler receives the string "stats". The fix is the same as in Express (Day 8): declare the static route before the parameterized one. For larger controllers, group static routes at the top and add a test per static path, because reordering during a refactor re-introduces the bug silently. Alternative designs avoid the clash entirely: move stats to a separate resource path (/item-stats) or a different controller.`,
        example: {
          title: `Static route declared before the parameter route`,
          language: 'typescript',
          code: `import 'reflect-metadata';
import { Controller, Get, Module, Param } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { AddressInfo } from 'node:net';

@Controller('items')
class ItemsController {
  @Get('stats') // before ':id'
  stats() {
    return { stats: true };
  }

  @Get(':id')
  one(@Param('id') id: string) {
    return { id };
  }
}

@Module({ controllers: [ItemsController] })
class AppModule {}

const app = await NestFactory.create(AppModule, { logger: false });
await app.listen(0, '127.0.0.1');
const base = 'http://127.0.0.1:' + (app.getHttpServer().address() as AddressInfo).port;
for (const path of ['/items/stats', '/items/5']) {
  const response = await fetch(base + path);
  console.log(path + ' -> ' + (await response.text()));
}
await app.close();`,
          expectedOutput: `/items/stats -> {"stats":true}
/items/5 -> {"id":"5"}`,
        },
      },
    },
    {
      id: 'day-13-ex2',
      prompt: `Show the difference between @Res() and @Res({ passthrough: true }). Write one handler that sends a 202 with a raw string by using the response object directly, and one that returns an object while setting the status through the injected response. Explain what breaks if you add @Res() but still return a value.`,
      solution: {
        explanation: `With @Res() (no options), Nest hands control of the response to the handler: the return value is ignored, nothing is sent automatically, and framework features that wrap the response (interceptors that transform the result, automatic serialization) do not apply, so you must call res.send, res.json or res.end yourself or the request hangs. With passthrough: true Nest keeps managing the response: you may change the status, set headers or cookies on the injected object, and still return a value that Nest serializes. Use passthrough for headers, cookies and dynamic statuses and keep plain @Res() for cases that really need the raw object, such as piping a stream. If you add @Res() and still return a value without sending, the client waits until a timeout, a very common source of "my Nest endpoint hangs" reports.`,
        example: {
          title: `Raw @Res() versus passthrough`,
          language: 'typescript',
          code: `import 'reflect-metadata';
import { Controller, Get, Module, Res } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { Response } from 'express';
import type { AddressInfo } from 'node:net';

@Controller('demo')
class DemoController {
  @Get('raw')
  raw(@Res() res: Response): void {
    res.status(202).send('raw response'); // you are responsible for sending
  }

  @Get('mixed')
  mixed(@Res({ passthrough: true }) res: Response) {
    res.status(202); // adjust the response, but let Nest send the return value
    return { ok: true };
  }
}

@Module({ controllers: [DemoController] })
class AppModule {}

const app = await NestFactory.create(AppModule, { logger: false });
await app.listen(0, '127.0.0.1');
const base = 'http://127.0.0.1:' + (app.getHttpServer().address() as AddressInfo).port;
for (const path of ['/demo/raw', '/demo/mixed']) {
  const response = await fetch(base + path);
  console.log(path + ' -> ' + response.status + ' ' + (await response.text()));
}
await app.close();`,
          expectedOutput: `/demo/raw -> 202 raw response
/demo/mixed -> 202 {"ok":true}`,
        },
      },
    },
    {
      id: 'day-13-ex3',
      prompt: `Translate the Day 10 employee creation endpoint to Nest: POST /employees returns 201, the Location header /employees/<id> and the created employee DTO. Use only decorators and an injected response with passthrough.`,
      solution: {
        explanation: `The status is already 201 for POST, so no @HttpCode is needed (add it explicitly if you want the contract to be visible in code). The Location value depends on the new id, so a static @Header cannot express it; inject the response with passthrough, set the header, and return the DTO so Nest still serializes it. Keep the allow-list mapping (toDto) from Day 10 in the controller or in a mapper next to the DTO class, and keep the creation logic in a service (Day 14). Compared with Express, there is no res.status(201).location().json() chain; the declarative parts (status and body) are in the decorators and return value, and only the dynamic header touches the response object.`,
        example: {
          title: `201 with a Location header in Nest`,
          language: 'typescript',
          code: `import 'reflect-metadata';
import { Body, Controller, Module, Post, Res } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { Response } from 'express';
import type { AddressInfo } from 'node:net';

@Controller('employees')
class EmployeesController {
  private nextId = 1;

  @Post()
  create(@Body() body: { name: string }, @Res({ passthrough: true }) res: Response) {
    const employee = { id: this.nextId++, name: body.name };
    res.setHeader('Location', '/employees/' + employee.id);
    return employee;
  }
}

@Module({ controllers: [EmployeesController] })
class AppModule {}

const app = await NestFactory.create(AppModule, { logger: false });
await app.listen(0, '127.0.0.1');
const port = (app.getHttpServer().address() as AddressInfo).port;
const response = await fetch('http://127.0.0.1:' + port + '/employees', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ name: 'Ada' }),
});
console.log(response.status + ' Location=' + response.headers.get('location') + ' ' + (await response.text()));
await app.close();`,
          expectedOutput: `201 Location=/employees/1 {"id":1,"name":"Ada"}`,
        },
      },
    },
    {
      id: 'day-13-ex4',
      prompt: `Plan the module graph for the HR system: AuthModule, EmployeesModule, DepartmentsModule, LeaveModule, AuditModule, DatabaseModule, ConfigModule. For each module state what it imports and exports, and justify any global module you choose.`,
      solution: {
        explanation: `ConfigModule is the best candidate for @Global() because nearly every module needs typed configuration, and it has no business logic; export ConfigService. DatabaseModule provides the connection pool and repositories' base infrastructure and exports DATABASE_POOL (Day 22), imported explicitly by modules with data access (not global, so dependencies are visible). EmployeesModule imports DatabaseModule, provides EmployeesService and EmployeesRepository, and exports EmployeesService because Auth and Leave need lookups. DepartmentsModule imports DatabaseModule and exports DepartmentsService; employees may import it to validate department ids. AuthModule imports EmployeesModule (to find users) and ConfigModule, provides AuthService and guards, and exports the guards and decorators (JwtAuthGuard, Roles) used by other controllers. LeaveModule imports EmployeesModule, AuditModule and DatabaseModule and exports nothing, since nothing depends on it. AuditModule imports DatabaseModule and exports AuditService, so state changes in other modules can record history. The dependencies form a directed graph without cycles: Leave depends on Employees and Audit, Auth depends on Employees, and Employees depends only on infrastructure. If a cycle appears (Employees needing Leave balances), extract a shared BalanceModule or publish events rather than reaching for forwardRef.`,
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Running Nest with an esbuild-based runner (tsx, Vite) or a tsconfig without emitDecoratorMetadata, then seeing "Nest can't resolve dependencies of the X (?)".`,
      correction: `Compile with tsc, SWC or ts-node configured for experimentalDecorators and emitDecoratorMetadata (nest start does this). The question mark marks a constructor parameter whose type metadata is missing.`,
    },
    {
      mistake: `Using import type for classes that appear in decorated signatures (DTOs, injected services), so the class does not exist at runtime and validation or injection silently fails.`,
      correction: `Import classes as values wherever decorator metadata references them; reserve import type for pure interfaces and type aliases.`,
    },
    {
      mistake: `Declaring @Get(":id") before static routes in the same controller, or forgetting that route order is declaration order.`,
      correction: `Put static paths first, add a test for each, or restructure the URLs so a parameter route cannot shadow a fixed one.`,
    },
    {
      mistake: `Injecting @Res() just to send JSON and then returning a value (or forgetting to send), causing hanging requests and bypassed interceptors.`,
      correction: `Return values and use decorators. When you need the response object to set a header or cookie, use @Res({ passthrough: true }) and still return the body.`,
    },
    {
      mistake: `Importing a class from another module's file and listing it in providers again to "make it work", creating a second instance with separate state.`,
      correction: `Import the module that provides it and have that module export the provider, so there is exactly one shared instance and a declared dependency.`,
    },
    {
      mistake: `Treating decorated parameter types as validation (@Body() body: CreateTaskDto does nothing by itself), or putting business logic in controllers because it is convenient.`,
      correction: `Add a ValidationPipe (Day 15) to enforce DTO rules and keep controllers thin: map input, call a provider, return a DTO.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-13-q1',
      topic: 'express-and-nest',
      question: `What is NestJS, how does it relate to Express, and when would you choose it over plain Express?`,
      answer: `NestJS is an opinionated, TypeScript-first server framework that provides application structure: modules, controllers, providers, dependency injection and a standard set of extension points (middleware, guards, interceptors, pipes, exception filters). It runs on top of an HTTP adapter, Express by default or Fastify, so it does not replace the HTTP layer; req and res are the adapter's objects and Express middleware still works. Compared with plain Express it trades flexibility for convention: a uniform project layout, automatic wiring through the DI container, declarative validation and documentation, and strong testing utilities. It fits larger codebases and teams that need consistent architecture and long-term maintainability. Plain Express (or Fastify) is a better fit for small services, scripts and teams that prefer assembling their own minimal stack. The costs of Nest are a learning curve, decorator and metadata indirection, heavier startup and more boilerplate for tiny apps.`,
    },
    {
      id: 'day-13-q2',
      topic: 'express-and-nest',
      question: `What are modules in NestJS and why do they matter?`,
      answer: `A module is a class decorated with @Module that groups a cohesive set of controllers and providers and declares its public API. Its metadata has imports (other modules whose exports it needs), controllers (HTTP adapters), providers (injectable classes created within the module's scope) and exports (the providers other importing modules may use). Anything not exported is private. Modules matter because they make dependencies explicit and checkable: at startup the container validates that every injected dependency is visible in the module context and fails fast otherwise. They enforce boundaries, so features cannot reach into each other's internals, make it easy to test or extract a feature, and scope singletons (a module's providers are shared by everything that imports it). Global modules and dynamic modules (forRoot, register) cover cross-cutting infrastructure and configurable libraries, and circular module dependencies are a design smell to resolve by extracting shared code.`,
    },
    {
      id: 'day-13-q3',
      topic: 'express-and-nest',
      question: `How do decorators and reflect-metadata make NestJS work?`,
      answer: `Decorators are functions executed when a class or member is defined. Nest's decorators do not change behavior directly; they attach metadata using reflect-metadata: @Controller stores a path prefix on the class, @Get stores an HTTP method and path on the method, @Injectable marks a class as a provider, parameter decorators record which request part to inject, and @Module stores the module graph. With the emitDecoratorMetadata compiler option, TypeScript additionally emits the constructor parameter types (design:paramtypes) which the DI container reads to know which provider to inject. At bootstrap Nest scans the module tree, reads the metadata, instantiates providers in dependency order, and registers an Express (or Fastify) route for each controller method that extracts arguments and calls the method. Consequently the compiler must support legacy decorators with metadata emission; esbuild-based runners that do not emit it cause injection failures.`,
    },
    {
      id: 'day-13-q4',
      topic: 'express-and-nest',
      question: `What are the default status codes and error responses in Nest, and what happens when you use @Res() in a handler?`,
      answer: `By default POST handlers return 201 and other methods 200; @HttpCode(n) overrides it. Returned objects are serialized as JSON, strings are sent as text, and promises are awaited. Throwing an HttpException (or subclasses such as NotFoundException or BadRequestException) produces a JSON body { statusCode, message, error } with the matching status, and any other thrown error becomes a 500 with a generic message while the real error is logged. Unknown routes also return the 404 JSON shape. When a handler injects @Res() the framework switches to library-specific mode: Nest no longer sends the handler's return value, and features such as interceptors that rely on the returned value or automatic serialization do not apply, so the handler must end the response. Using @Res({ passthrough: true }) keeps Nest's automatic handling while allowing headers, cookies and status changes on the injected response.`,
    },
    {
      id: 'day-13-q5',
      topic: 'express-and-nest',
      question: `How would you organize a Nest project for a domain with employees, departments and leave requests?`,
      answer: `Create one feature module per bounded context (EmployeesModule, DepartmentsModule, LeaveModule, plus AuthModule and AuditModule), each with its own controller, service, repository and DTOs under a feature folder. Infrastructure goes into DatabaseModule and ConfigModule (the latter may be global). Modules import only what they need, and each exports a small set of providers (for example EmployeesService) so that dependencies are visible and point one way: Leave depends on Employees and Audit, Auth depends on Employees, nothing depends on Leave. Controllers stay thin (map input, call a service, return DTOs), services contain rules and transactions, repositories isolate SQL. Cross-cutting behavior lives in global pipes (validation), guards (authentication and roles), filters (error format) and interceptors (logging, timing) registered in main.ts or the app module. Avoid cycles by extracting shared logic or using events, and keep the module graph documented because it is the application's architecture.`,
    },
  ],
} satisfies LessonContent;
