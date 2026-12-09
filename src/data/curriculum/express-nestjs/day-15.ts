import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    `Recite the NestJS request pipeline in order (middleware, guards, interceptors before, pipes, handler, interceptors after, exception filters) and explain what each stage may see and do.`,
    `Choose the right extension point for a concern (authentication, authorization, parsing and validation, logging and timing, response mapping, error formatting) instead of defaulting to middleware.`,
    `Configure ValidationPipe with class-validator DTOs: whitelist, forbidNonWhitelisted, transform and implicit conversion, and read the default array-of-messages error shape.`,
    `Write a custom pipe, guard, interceptor and exception filter, and apply them at method, controller, global and DI-aware (APP_*) scope.`,
    `Translate HttpException and unexpected errors into one consistent problem+json contract with a catch-all filter, without leaking internals.`,
    `Explain how guards use ExecutionContext and metadata (Reflector) to implement declarative rules, and why guards, not middleware, are Nest's authorization mechanism.`,
    `Unit-test pipes, guards, interceptors and filters as plain classes, and compare the whole model with the Express middleware chain from Day 9.`,
  ],
  sections: [
    {
      id: 'the-pipeline',
      title: `The request pipeline: five extension points, one fixed order`,
      blocks: [
        {
          kind: 'paragraph',
          text: `In Express, every cross-cutting concern is middleware, and correctness depends on the order you register them. NestJS keeps Express-style middleware but also splits the concerns into four more specific mechanisms that run at fixed positions, so the order is guaranteed by the framework instead of by discipline. Each has a different signature and a different view of the request, which also communicates intent: a guard answers a yes or no question, a pipe converts or validates an argument, an interceptor wraps the handler, and a filter converts errors to responses.`,
        },
        {
          kind: 'list',
          items: [
            `1. Middleware: a function (req, res, next) or class, identical to Express middleware. It runs first, knows nothing about which handler will run, and is suited to generic HTTP work: request ids, access logs, body-parser options, cookie parsing, helmet and CORS.`,
            `2. Guards: classes with canActivate(context) that return true, false or a promise or observable of them. They run after middleware and know exactly which controller and method will run (through ExecutionContext and metadata). Authentication and authorization decisions belong here: returning false produces 403, throwing UnauthorizedException produces 401.`,
            `3. Interceptors (before): classes with intercept(context, next) that wrap the handler through an RxJS pipeline. Code before next.handle() runs before the pipes and handler; they are the place for timing, logging, caching, retries, timeouts and transforming responses.`,
            `4. Pipes: classes with transform(value, metadata) that run on each handler argument (body, query, param) immediately before the handler. They validate and convert: ParseIntPipe, ValidationPipe, or your own pipe that turns a date string into a Date.`,
            `5. The handler: your controller method, called with the transformed arguments.`,
            `6. Interceptors (after): operators on the observable returned by next.handle() run on the handler's result, in reverse order of registration, for response mapping and metrics.`,
            `7. Exception filters: classes with catch(exception, host) that run when anything above throws. They convert the exception into the HTTP response and are therefore the single place that defines your error contract.`,
          ],
        },
        {
          kind: 'paragraph',
          text: `The example traces one request through every stage using shared logging. It also shows how an exception thrown by the handler, and a refusal by the guard, end the pipeline early: when the guard rejects the request the interceptor, pipe and handler never run, and in both failure cases the filter runs last and formats the response. The filter is scoped to the controller; registration scope controls where a component applies (method, controller or global).`,
        },
        {
          kind: 'code',
          example: {
            title: `Tracing the whole pipeline (pipeline.ts)`,
            language: 'typescript',
            code: `import 'reflect-metadata';
import { BadRequestException, Catch, Controller, Get, HttpException, Injectable, Module, Query, UseFilters, UseGuards, UseInterceptors } from '@nestjs/common';
import type { ArgumentsHost, CallHandler, CanActivate, ExceptionFilter, ExecutionContext, MiddlewareConsumer, NestInterceptor, NestModule, PipeTransform } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { Response } from 'express';
import { tap } from 'rxjs';
import type { Observable } from 'rxjs';
import type { AddressInfo } from 'node:net';

const trace: string[] = [];

function traceMiddleware(_req: unknown, _res: unknown, next: () => void): void {
  trace.push('middleware');
  next();
}

@Injectable()
class TraceGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    trace.push('guard');
    const request = context.switchToHttp().getRequest<{ headers: Record<string, string | undefined> }>();
    return request.headers['x-block'] === undefined; // false becomes 403 Forbidden
  }
}

@Injectable()
class TraceInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    trace.push('interceptor:before');
    return next.handle().pipe(tap(() => trace.push('interceptor:after')));
  }
}

@Injectable()
class TracePipe implements PipeTransform<string, string> {
  transform(value: string): string {
    trace.push('pipe');
    return value;
  }
}

@Catch(HttpException)
class TraceFilter implements ExceptionFilter {
  catch(exception: HttpException, host: ArgumentsHost): void {
    trace.push('filter');
    const response = host.switchToHttp().getResponse<Response>();
    response.status(exception.getStatus()).json({ handledBy: 'TraceFilter', message: exception.message });
  }
}

@Controller('pipeline')
@UseGuards(TraceGuard)
@UseInterceptors(TraceInterceptor)
@UseFilters(TraceFilter)
class PipelineController {
  @Get()
  run(@Query('n', TracePipe) n: string) {
    trace.push('handler');
    if (n === '0') throw new BadRequestException('n must not be 0');
    return { n };
  }
}

@Module({ controllers: [PipelineController] })
class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(traceMiddleware).forRoutes(PipelineController);
  }
}

const app = await NestFactory.create(AppModule, { logger: false });
await app.listen(0, '127.0.0.1');
const base = 'http://127.0.0.1:' + (app.getHttpServer().address() as AddressInfo).port;

async function call(label: string, path: string, headers: Record<string, string> = {}): Promise<void> {
  const response = await fetch(base + path, { headers });
  console.log(label + ' -> ' + response.status + ' ' + (await response.text()));
  console.log('  ' + trace.join(' | '));
  trace.length = 0;
}

await call('success', '/pipeline?n=5');
await call('handler throws', '/pipeline?n=0');
await call('guard rejects', '/pipeline?n=5', { 'x-block': '1' });
await app.close();`,
            expectedOutput: `success -> 200 {"n":"5"}
  middleware | guard | interceptor:before | pipe | handler | interceptor:after
handler throws -> 400 {"handledBy":"TraceFilter","message":"n must not be 0"}
  middleware | guard | interceptor:before | pipe | handler | filter
guard rejects -> 403 {"handledBy":"TraceFilter","message":"Forbidden resource"}
  middleware | guard | filter`,
          },
        },
        {
          kind: 'list',
          items: [
            `Why the order is not interchangeable: authorization (guard) must run before any validation or business work so unauthorized callers cannot probe your validation messages or trigger side effects, and validation (pipe) must run after interceptors so timing and logging cover the pipes too. Express gives you none of those guarantees automatically.`,
            `Interceptors wrap the handler like Koa-style onion layers: first registered runs outermost, and the "after" parts unwind in reverse. If the handler throws, the tap callback never runs because the observable errors; use catchError to recover or to record failures.`,
            `Components apply at several scopes. Method and controller scope (@UseGuards, @UsePipes, @UseInterceptors, @UseFilters) are declared next to the code; global scope (app.useGlobalPipes, app.useGlobalGuards and so on) applies to the entire app. Global components registered with app.use* in main.ts are created outside the DI container and cannot inject dependencies. Registering them as providers with the APP_PIPE, APP_GUARD, APP_INTERCEPTOR or APP_FILTER tokens in a module keeps them inside the container, so they can inject services (a ConfigService, a repository), and they remain global.`,
            `Frontend comparison: this is more explicit than a React Router data pipeline, which already separates loaders, actions and error boundaries. A guard is like a route guard returning true or redirecting, a pipe is like a Zod parse step in a loader, an interceptor is an axios interceptor pair (request and response), and an exception filter is an error boundary that renders the error response.`,
          ],
        },
      ],
    },
    {
      id: 'pipes-validation',
      title: `Pipes and ValidationPipe with DTO classes`,
      blocks: [
        {
          kind: 'paragraph',
          text: `A pipe receives the raw value of one handler argument and either returns the (possibly converted) value or throws. Built-in pipes cover common conversions: ParseIntPipe, ParseFloatPipe, ParseBoolPipe, ParseUUIDPipe, ParseEnumPipe and DefaultValuePipe. The most important one is ValidationPipe. It reads the declared parameter type from the emitted metadata (this is why DTOs are classes and why imports of DTOs must be value imports), converts the plain JSON object to an instance of that class with class-transformer, then validates it with class-validator decorators placed on the properties. On failure it throws BadRequestException whose message is an array of constraint messages, giving Nest's default validation error shape. Day 11 did the equivalent with Zod middleware; Nest's equivalent is declarative and attached to the type of the argument.`,
        },
        {
          kind: 'list',
          items: [
            `whitelist: true strips properties that have no validation decorator, the mass-assignment defense from Day 11. forbidNonWhitelisted: true goes further and rejects the request with an explicit error ("property role should not exist"). Enable at least whitelist globally.`,
            `transform: true returns an instance of the DTO class (with defaults and @Type conversions applied) instead of the plain object, and converts primitive route parameters to their declared type. Without it, a handler typed as number can still receive a string. Query strings need @Type(() => Number) (or enableImplicitConversion: true) to become numbers.`,
            `Nested objects need @ValidateNested() plus @Type(() => ChildDto); arrays use { each: true }. Forgetting @ValidateNested means nested objects pass unvalidated.`,
            `Messages: each decorator has a default message ("email must be an email") that you can override with the message option. The array form lets a client show every problem, but it is a flat list of strings, so most APIs wrap it in a custom exception factory or a catch-all filter that maps to the field-level contract from Day 11 (exceptionFactory option).`,
            `class-validator checks shape and ranges. Business and database rules (uniqueness, existence) still belong in services and constraints (Days 12 and 19). Putting a database call in a validator decorator is possible but hides I/O in a place people do not expect.`,
            `Alternatives: schema libraries such as Zod can be used with a small custom pipe (new ZodValidationPipe(schema)), which gives you one schema for both static types and runtime checks without decorators and metadata. Nest does not force class-validator.`,
          ],
        },
        {
          kind: 'code',
          example: {
            title: `ValidationPipe with DTO classes (validation.ts)`,
            language: 'typescript',
            code: `import 'reflect-metadata';
import { Body, Controller, Get, Module, Post, Query, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Type } from 'class-transformer';
import { IsEmail, IsInt, IsOptional, Matches, Max, Min } from 'class-validator';
import type { AddressInfo } from 'node:net';

class CreateEmployeeDto {
  @Matches(/\\S/, { message: 'name must be a non-blank string' })
  name!: string;

  @IsEmail({}, { message: 'email must be an email' })
  email!: string;

  @IsOptional()
  @IsInt({ message: 'age must be an integer' })
  @Min(18, { message: 'age must not be less than 18' })
  age?: number;
}

class ListQueryDto {
  @Type(() => Number)
  @IsInt({ message: 'limit must be an integer number' })
  @Min(1, { message: 'limit must not be less than 1' })
  @Max(100, { message: 'limit must not be greater than 100' })
  limit: number = 20;
}

@Controller('employees')
class EmployeesController {
  @Post()
  create(@Body() dto: CreateEmployeeDto) {
    return { received: dto, isDto: dto instanceof CreateEmployeeDto };
  }

  @Get()
  list(@Query() query: ListQueryDto) {
    return { limit: query.limit, type: typeof query.limit };
  }
}

@Module({ controllers: [EmployeesController] })
class AppModule {}

const app = await NestFactory.create(AppModule, { logger: false });
app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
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

await call('POST', '/employees', { name: 'Ada', email: 'ada@example.com', age: 36 });
await call('POST', '/employees', { name: '', email: 'nope', age: 12 });
await call('POST', '/employees', { name: 'Eve', email: 'eve@example.com', role: 'admin' });
await call('GET', '/employees');
await call('GET', '/employees?limit=5');
await call('GET', '/employees?limit=500');
await app.close();`,
            expectedOutput: `POST /employees -> 201 {"received":{"name":"Ada","email":"ada@example.com","age":36},"isDto":true}
POST /employees -> 400 {"message":["name must be a non-blank string","email must be an email","age must not be less than 18"],"error":"Bad Request","statusCode":400}
POST /employees -> 400 {"message":["property role should not exist"],"error":"Bad Request","statusCode":400}
GET /employees -> 200 {"limit":20,"type":"number"}
GET /employees?limit=5 -> 200 {"limit":5,"type":"number"}
GET /employees?limit=500 -> 400 {"message":["limit must not be greater than 100"],"error":"Bad Request","statusCode":400}`,
          },
        },
        {
          kind: 'list',
          items: [
            `Install the two supporting packages with npm install class-validator class-transformer. DTO classes are the single declaration: they supply the TypeScript type for the handler, the runtime rules, and (with @nestjs/swagger) the OpenAPI schema.`,
            `The first call shows transform: the handler receives a real CreateEmployeeDto instance, not a plain object. Without transform: true, isDto would be false even though validation passed.`,
            `Whitelist plus forbidNonWhitelisted turns the privileged-field attempt into an explicit 400. Teams that prefer silent stripping set only whitelist: true.`,
            `The query DTO shows two details: @Type(() => Number) converts the query string, and the property initializer (limit = 20) provides the default because transform creates an instance of the class.`,
            `A custom pipe is only a class with a transform method. Register it at parameter level (@Query("date", ParseDatePipe)), or globally, and unit-test it by calling transform directly (Exercise 2).`,
          ],
        },
      ],
    },
    {
      id: 'guards-filters',
      title: `Guards and exception filters: access decisions and one error contract`,
      blocks: [
        {
          kind: 'paragraph',
          text: `Guards exist for one decision: may this request proceed to this handler? A guard gets an ExecutionContext, which exposes the underlying request and, importantly, the class and handler about to run (context.getClass(), context.getHandler()). That lets a guard read declarative metadata set by decorators (@Roles("admin"), @Public()) through the Reflector helper, so authorization rules are written beside the route, not scattered through code. Guards run after middleware, so authentication middleware can attach req.user and a guard can check it, but in Nest the common pattern is a single AuthGuard that does both. Day 16 builds JWT authentication and role-based guards on exactly this mechanism. Return false for 403, or throw UnauthorizedException (401) to distinguish "not logged in" from "not allowed".`,
        },
        {
          kind: 'paragraph',
          text: `Exception filters define how errors become responses. Without a custom filter, Nest answers HttpException with { statusCode, message, error } and any other error with a plain 500. A filter decorated with @Catch() (no arguments) catches everything, and @Catch(HttpException) catches only HTTP exceptions. A single catch-all filter registered globally gives the whole application the same contract, the same as the central Express error handler from Day 11: expected errors (HttpException subclasses, domain errors you map to them) get their status and a safe message, and every unexpected error becomes a generic 500 whose details are logged, not returned. The example registers its filter as an APP_FILTER provider so it is DI-managed, and applies a guard at controller level.`,
        },
        {
          kind: 'code',
          example: {
            title: `API-key guard and a catch-all problem+json filter (errors.ts)`,
            language: 'typescript',
            code: `import 'reflect-metadata';
import { Catch, Controller, Get, HttpException, Injectable, Module, UnauthorizedException, UseGuards } from '@nestjs/common';
import type { ArgumentsHost, CanActivate, ExceptionFilter, ExecutionContext } from '@nestjs/common';
import { APP_FILTER, NestFactory } from '@nestjs/core';
import type { Response } from 'express';
import type { AddressInfo } from 'node:net';

const logged: string[] = [];

@Injectable()
class ApiKeyGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{ headers: Record<string, string | undefined> }>();
    const key = request.headers['x-api-key'];
    if (key !== 'secret') throw new UnauthorizedException('Valid API key required');
    return true;
  }
}

@Catch()
class ProblemFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    let status = 500;
    let title = 'Internal Server Error';
    let detail: string | undefined;
    let errors: string[] | undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
    }
    if (status === 401) response.set('WWW-Authenticate', 'ApiKey realm="secure"');
    if (exception instanceof HttpException && status < 500) {
      const body = exception.getResponse() as string | { message?: string | string[]; error?: string };
      title = typeof body === 'string' ? exception.name : (body.error ?? exception.name);
      const message = typeof body === 'string' ? body : body.message;
      if (Array.isArray(message)) errors = message;
      else detail = message;
    } else {
      title = status === 500 ? 'Internal Server Error' : 'Server error';
      logged.push('request failed with status ' + status); // add redacted diagnostics in production
    }

    response
      .status(status)
      .type('application/problem+json')
      .json({ type: 'about:blank', title, status, ...(detail ? { detail } : {}), ...(errors ? { errors } : {}) });
  }
}

@Controller('public')
class PublicController {
  @Get()
  read() {
    return { public: true };
  }
}

@Controller('secure')
@UseGuards(ApiKeyGuard)
class SecureController {
  @Get()
  read() {
    return { secret: 42 };
  }

  @Get('boom')
  boom(): never {
    throw new Error('db exploded');
  }
}

@Module({
  controllers: [PublicController, SecureController],
  providers: [{ provide: APP_FILTER, useClass: ProblemFilter }], // global, but created by the DI container
})
class AppModule {}

const app = await NestFactory.create(AppModule, { logger: false });
await app.listen(0, '127.0.0.1');
const base = 'http://127.0.0.1:' + (app.getHttpServer().address() as AddressInfo).port;

async function call(label: string, path: string, headers: Record<string, string> = {}): Promise<void> {
  const response = await fetch(base + path, { headers });
  console.log(label + ' -> ' + response.status + ' ' + (await response.text()));
}

await call('GET /public', '/public');
await call('GET /secure', '/secure');
await call('GET /secure (wrong key)', '/secure', { 'x-api-key': 'nope' });
await call('GET /secure (valid key)', '/secure', { 'x-api-key': 'secret' });
await call('GET /secure/boom', '/secure/boom', { 'x-api-key': 'secret' });
console.log('logged: ' + logged.join('; '));
await app.close();`,
            expectedOutput: `GET /public -> 200 {"public":true}
GET /secure -> 401 {"type":"about:blank","title":"Unauthorized","status":401,"detail":"Valid API key required"}
GET /secure (wrong key) -> 401 {"type":"about:blank","title":"Unauthorized","status":401,"detail":"Valid API key required"}
GET /secure (valid key) -> 200 {"secret":42}
GET /secure/boom -> 500 {"type":"about:blank","title":"Internal Server Error","status":500}
logged: request failed with status 500`,
          },
        },
        {
          kind: 'list',
          items: [
            `The guard is attached at controller level, so /public stays open and every route in SecureController is protected, including routes added later; this removes the Express risk of declaring a route above the guard (Day 9).`,
            `The filter's contract matches Day 10 and Day 11: a stable shape, an errors array when the validation pipe produced a list of messages, and no internal details in 5xx bodies. All errors thrown by guards, pipes, interceptors and handlers pass through it.`,
            `Domain errors from services (Day 12) can be mapped in the filter (if exception instanceof DomainError, look up its status) or converted to HttpExceptions at the controller boundary. Keep services free of Nest HTTP exceptions if they might be reused by jobs.`,
            `Real applications also set a request id in middleware (or with nestjs-cls) and include it in the problem body and the log line, and log 5xx with the stack trace. The Nest Logger (new Logger(ProblemFilter.name)) is the idiomatic sink, and it can be replaced by pino for structured output (Day 27).`,
            `Do not put business rules into guards. A guard that loads records and decides domain outcomes becomes a second service layer that is hard to test and bypassed by other entry points. Guards decide who may call; services decide what is valid.`,
          ],
        },
      ],
    },
    {
      id: 'choosing-and-testing',
      title: `Choosing the right component, and testing them`,
      blocks: [
        {
          kind: 'list',
          items: [
            `Middleware: needs raw req, res and next; independent of which handler runs; includes third-party Express middleware (helmet, cors, compression, cookie-parser, express.json options).`,
            `Guard: allow or deny access based on identity, roles, permissions or feature flags, using handler metadata. Never transforms input.`,
            `Pipe: transform or validate a single argument (parse an id, validate a DTO). Pure and easy to unit-test.`,
            `Interceptor: cross-cutting behavior around the handler's execution or result: timing, logging with the response, caching, timeouts, mapping every response into an envelope, mapping errors with catchError.`,
            `Exception filter: translate thrown exceptions into responses, and own the error contract.`,
            `Request-scoped context: store the request id or user with AsyncLocalStorage (nestjs-cls) rather than a request-scoped provider chain.`,
          ],
        },
        {
          kind: 'paragraph',
          text: `All five kinds are plain classes with one method, so they are unit-testable without booting an application: instantiate the class, pass a hand-made ExecutionContext or ArgumentsHost stub with only the pieces it reads, and assert the result or thrown exception. Reserve application-level tests (Test.createTestingModule with supertest, Day 17) for proving that the components are registered, scoped and ordered as intended, because misconfiguration (a global pipe never registered, a guard on the wrong controller) is invisible to unit tests of the class itself. For production, remember that the validation and filter behavior is part of your public contract (Day 10): changing the message format is a breaking change.`,
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-15-ex1',
      prompt: `For each requirement choose middleware, guard, pipe, interceptor or exception filter and justify it: (a) attach a request id and log every request line; (b) allow only managers to approve leave; (c) convert the "date" query parameter to a Date and reject bad values; (d) measure handler duration and set an X-Response-Time header; (e) return problem+json for every failure; (f) wrap every successful response in { data }; (g) apply helmet security headers.`,
      solution: {
        explanation: `(a) Middleware (or pino-http as middleware): it is generic HTTP work that must run for every request, including those a guard rejects, and does not depend on the handler. (b) Guard with a @Roles("manager") decorator and a Reflector read: it is an access decision that depends on the handler's declared metadata, and it must run before validation and the handler. Record-level rules ("is this their direct report") belong in the service. (c) Pipe: it converts and validates a single argument right before the handler, and is trivially unit-testable. (d) Interceptor: it wraps handler execution with RxJS, so it can start a timer before next.handle() and read the elapsed time after; it can set the header on the response object. (e) Exception filter, registered globally: the only mechanism that sees every exception from guards, pipes, interceptors and handlers. (f) Interceptor with a map operator, because it sees the handler result. Be careful with envelopes when the contract mixes bare resources and lists (Day 10). (g) Middleware: helmet is Express middleware that sets headers on every response, independent of routing.`,
      },
    },
    {
      id: 'day-15-ex2',
      prompt: `Write a ParseDatePipe that accepts YYYY-MM-DD strings, returns a Date at 00:00 UTC, and throws BadRequestException for malformed or impossible dates (such as 2026-02-30). Test it by calling transform directly.`,
      solution: {
        explanation: `A pipe is a class with transform(value, metadata). Validate the format with a regular expression first, build the Date as UTC midnight (never from a local-time string), and confirm that the date round-trips (new Date("2026-02-30T00:00:00Z") rolls over to March 2 in some engines, and Invalid Date in others; comparing toISOString().startsWith(value) catches both). Throw BadRequestException so the framework answers 400 with the message, and so a filter can format it. Since the pipe has no dependencies you can use it as @Query("from", ParseDatePipe) or register it globally for a typed parameter. Testing by direct call needs no application and no HTTP, which is the main reason to keep pipes small and pure.`,
        example: {
          title: `A custom pipe tested directly`,
          language: 'typescript',
          code: `import 'reflect-metadata';
import { BadRequestException, Injectable } from '@nestjs/common';
import type { PipeTransform } from '@nestjs/common';

@Injectable()
export class ParseDatePipe implements PipeTransform<string, Date> {
  transform(value: string): Date {
    if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) throw new BadRequestException('Validation failed (date string YYYY-MM-DD expected)');
    const date = new Date(value + 'T00:00:00Z');
    if (Number.isNaN(date.getTime()) || !date.toISOString().startsWith(value)) {
      throw new BadRequestException('Validation failed (not a real calendar date)');
    }
    return date;
  }
}

const pipe = new ParseDatePipe();
for (const input of ['2026-03-02', '2026-02-30', 'tomorrow']) {
  try {
    console.log(input + ' -> ' + pipe.transform(input).toISOString());
  } catch (error) {
    console.log(input + ' -> ' + (error as Error).message);
  }
}`,
          expectedOutput: `2026-03-02 -> 2026-03-02T00:00:00.000Z
2026-02-30 -> Validation failed (not a real calendar date)
tomorrow -> Validation failed (date string YYYY-MM-DD expected)`,
        },
      },
    },
    {
      id: 'day-15-ex3',
      prompt: `Write a TimingInterceptor that logs "METHOD URL took Nms" after the handler completes, using an injected clock, and unit-test it with a fake ExecutionContext and a fake CallHandler returning an RxJS observable.`,
      solution: {
        explanation: `The interceptor reads the start time before calling next.handle(), then uses the tap operator to record the duration when the observable emits (success). For failures use catchError or tap({ error }) so slow failures are also visible, which matters when you are chasing timeouts. Because intercept returns an observable, tests use of(value) as the downstream and lastValueFrom to await the emitted result. The fake ExecutionContext only needs the methods the interceptor calls, here switchToHttp().getRequest(). Injecting the clock (a function returning milliseconds) makes the duration deterministic; in production you would pass performance.now or process.hrtime. Interceptors run for every call of the route, so keep them cheap and non-blocking.`,
        example: {
          title: `Interceptor test with a fake context and handler`,
          language: 'typescript',
          code: `import 'reflect-metadata';
import { Injectable } from '@nestjs/common';
import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common';
import { lastValueFrom, of, tap } from 'rxjs';
import type { Observable } from 'rxjs';

@Injectable()
export class TimingInterceptor implements NestInterceptor {
  constructor(private readonly now: () => number, private readonly sink: string[]) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<{ method: string; url: string }>();
    const started = this.now();
    return next.handle().pipe(tap(() => this.sink.push(request.method + ' ' + request.url + ' took ' + (this.now() - started) + 'ms')));
  }
}

const ticks = [100, 142];
const sink: string[] = [];
const interceptor = new TimingInterceptor(() => ticks.shift() ?? 0, sink);

const context = { switchToHttp: () => ({ getRequest: () => ({ method: 'GET', url: '/x' }) }) } as unknown as ExecutionContext;
const handler: CallHandler = { handle: () => of({ a: 1 }) };

const result = await lastValueFrom(interceptor.intercept(context, handler));
console.log('result: ' + JSON.stringify(result));
console.log('logged: ' + sink.join('; '));`,
          expectedOutput: `result: {"a":1}
logged: GET /x took 42ms`,
        },
      },
    },
    {
      id: 'day-15-ex4',
      prompt: `You register ValidationPipe with app.useGlobalPipes in main.ts, but your integration test (built with Test.createTestingModule) shows invalid bodies reaching the controller, and an APP_PIPE provider that injects ConfigService fails with an unresolved dependency when registered via app.useGlobalPipes. Explain both and give fixes.`,
      solution: {
        explanation: `Global components registered with app.useGlobalPipes (and the other useGlobal* methods) are applied to the application instance created in main.ts. A testing module compiled with Test.createTestingModule does not run main.ts, so unless the test calls app.useGlobalPipes itself after createNestApplication(), the pipe is simply not installed; invalid bodies reach the controller and tests give a false sense of security. Fixes: move shared setup into a function (configureApp(app)) that both main.ts and tests call, or register the pipe as { provide: APP_PIPE, useValue: new ValidationPipe({...}) } in a module so it is part of the module graph that tests compile. The second problem is the reverse: components passed to app.useGlobal* are instantiated manually with new, outside the DI container, so they cannot receive injected dependencies. Provide DI-managed globals through APP_PIPE, APP_GUARD, APP_INTERCEPTOR and APP_FILTER providers with useClass, and the container injects ConfigService normally. A good habit is to write at least one test that sends an invalid body through the full app and asserts 400.`,
      },
    },
  ],
  commonMistakes: [
    {
      mistake: `Implementing authorization in middleware or inside handlers instead of guards, so rules are scattered and a new route can easily omit them.`,
      correction: `Use guards with declarative metadata (@Roles, @Public) applied at controller or global level, and keep record-level checks in services.`,
    },
    {
      mistake: `Forgetting to enable ValidationPipe, or enabling it without whitelist, and then assuming DTO decorators are enforced; also importing DTO classes with import type so metadata is lost.`,
      correction: `Register ValidationPipe globally (preferably via APP_PIPE) with whitelist and transform, import DTO classes as values, and add an integration test that sends an invalid body.`,
    },
    {
      mistake: `Registering global components with app.useGlobal* and expecting dependency injection to work, or expecting main.ts setup to apply in tests.`,
      correction: `Use APP_GUARD, APP_PIPE, APP_INTERCEPTOR and APP_FILTER providers for DI-aware globals, and share a configureApp function between main.ts and tests.`,
    },
    {
      mistake: `Returning raw exception messages (including database or library errors) from a catch-all filter, or logging nothing for unexpected errors.`,
      correction: `Map HttpException to its status and safe message, convert everything else to a generic 500, and log the original error with stack trace and request id.`,
    },
    {
      mistake: `Doing heavy or blocking work in interceptors and guards, or reading the request body there, so every request pays for it.`,
      correction: `Keep them light and non-blocking, use caching when decisions require lookups, and do business work in services.`,
    },
    {
      mistake: `Assuming the pipeline order from Express habits: expecting pipes to run before guards, or expecting the interceptor's after-logic to run when the handler throws.`,
      correction: `Remember the fixed order (middleware, guards, interceptors, pipes, handler, interceptors, filters) and use catchError or tap({ error }) for failure paths.`,
    },
  ],
  interviewQuestions: [
    {
      id: 'day-15-q1',
      topic: 'express-and-nest',
      question: `Describe the NestJS request lifecycle and what each stage is for.`,
      answer: `An incoming request passes through global, module and route middleware first (generic Express-style work such as request ids, logging, helmet and CORS). Then guards run, deciding whether the request may reach the handler using the ExecutionContext and metadata: authentication, roles and permissions, returning false for 403 or throwing for 401. Next come interceptors, whose code before next.handle() runs ahead of the handler (start timers, check caches). Pipes then transform and validate each handler argument (ParseIntPipe, ValidationPipe with DTOs). The controller method runs, then the interceptors' RxJS operators process the returned observable in reverse order (response mapping, metrics). If anything throws at any stage, exception filters catch the exception and produce the response, defining the error contract. The fixed order guarantees, for example, that unauthorized requests are rejected before any validation or business work happens.`,
    },
    {
      id: 'day-15-q2',
      topic: 'express-and-nest',
      question: `What is the difference between a guard and middleware in NestJS, and why are guards used for authorization?`,
      answer: `Middleware is Express-style (req, res, next) and runs before the framework resolves the route handler details, so it does not know which controller method will run or what metadata it has. A guard runs after middleware and receives an ExecutionContext that exposes the target class and handler, so it can read declarative metadata through Reflector (for example @Roles("admin") or @Public()) and make a decision specific to the endpoint. Guards have one responsibility, returning true or false (or throwing an HTTP exception), integrate with dependency injection at any scope, and run at a defined point before interceptors and pipes. That makes authorization declarative, discoverable and hard to forget: applying a guard at the controller or globally protects every route, including new ones. Middleware remains the right place for generic HTTP concerns that apply regardless of the handler.`,
    },
    {
      id: 'day-15-q3',
      topic: 'express-and-nest',
      question: `How does ValidationPipe work and which options matter most?`,
      answer: `ValidationPipe inspects the metatype of the decorated parameter (for example @Body() dto: CreateEmployeeDto), converts the plain incoming object into an instance of the DTO class using class-transformer, and validates it with class-validator decorators on its properties. If any constraint fails it throws a BadRequestException with an array of messages; otherwise it returns the validated value. Important options: whitelist strips properties without decorators and forbidNonWhitelisted rejects them, preventing mass assignment; transform returns DTO instances with applied conversions and defaults and converts primitive params to their declared types; enableImplicitConversion or @Type decorators convert query strings to numbers; exceptionFactory customizes the error shape; stopAtFirstError limits messages; and disableErrorMessages hides details. The pipe can only work if DTOs are classes imported as values, since TypeScript interfaces vanish at runtime, and nested structures need @ValidateNested and @Type.`,
    },
    {
      id: 'day-15-q4',
      topic: 'express-and-nest',
      question: `How do you implement consistent error responses in a NestJS API?`,
      answer: `Register a global exception filter, ideally as an APP_FILTER provider so it can use dependency injection, decorated with @Catch() to catch everything. In catch(exception, host) get the response from host.switchToHttp(). For HttpException, use getStatus() and getResponse() (whose message may be an array from ValidationPipe) to build a stable body, such as RFC 9457 problem+json with type, title, status, detail or an errors array and a request id. Map domain errors from services to statuses (either in the filter via a lookup table or by converting them into HttpExceptions at the controller boundary). For any other error, log the original with stack trace and request id and return a generic 500 without internals. Because every exception from guards, pipes, interceptors and handlers goes through the filter, clients see one shape. Verify it in integration tests, and treat the shape as part of the API contract.`,
    },
    {
      id: 'day-15-q5',
      topic: 'express-and-nest',
      question: `What is the difference between app.useGlobalPipes() and registering APP_PIPE in a module, and why does it matter for testing?`,
      answer: `app.useGlobalPipes(new ValidationPipe()) in main.ts installs the pipe on that application instance, but the instance is constructed manually, outside the dependency injection container, so it cannot inject providers such as ConfigService. Also, it only exists when main.ts runs: a testing module created with Test.createTestingModule has no such pipe unless the test applies the same setup, which leads to tests that bypass validation. Registering { provide: APP_PIPE, useClass: ValidationPipe } (or useValue) in a module makes it part of the module graph: it is still global in effect, can have injected dependencies, and is automatically present whenever that module is compiled, including in tests. The same applies to APP_GUARD, APP_INTERCEPTOR and APP_FILTER. If you do use app.useGlobal*, extract a configureApp(app) function used by both main.ts and the test bootstrap so they cannot diverge.`,
    },
  ],
} satisfies LessonContent;
