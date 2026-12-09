import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    'Choose between the callback, Promise (node:fs/promises) and synchronous file-system APIs and explain the cost of each.',
    'Build, normalize, resolve and take apart paths with node:path, and explain the difference between path.join and path.resolve.',
    'Explain the difference between the current working directory and the directory of the running file, and locate files relative to the source reliably.',
    'Read, write, append, copy, rename, list and delete files and directories, including recursive operations and temporary directories.',
    'Write files safely: atomic replacement via temp file + rename, correct flags, and awareness of partial writes and crashes.',
    'Handle file-system errors by code (ENOENT, EEXIST, EACCES, EISDIR, ENOTEMPTY) instead of by message text.',
    'Defend against path traversal when a path contains user input, and explain what symlinks do to naive checks.',
    'Recognize when readFile is the wrong tool (large files) and when streams (Day 5) are required.',
  ],
  sections: [
    {
      id: 'fs-overview',
      title: 'The file system from a backend\'s point of view',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'In the browser you cannot touch the user\'s disk without an explicit file picker. On a server the file system is a first-class resource: you read configuration and templates, write uploads and logs, create temporary files for report generation, and serve static assets. It is also a dangerous resource because paths are strings that often include user input, files are shared mutable state between processes, and disks are slow and sometimes read-only or ephemeral (a container\'s writable layer survives a stop and start of the same container, but is lost when the container is removed or replaced, which is what a redeploy normally does; mounted volumes have their own lifecycle, so keep durable data in external storage or a volume).',
        },
        {
          kind: 'paragraph',
          text:
            'Node exposes the file system through the node:fs module in three flavors. Callback style (fs.readFile(path, cb)) is the original API. Promise style (node:fs/promises) is what you should use in new code: await-friendly and composable. Synchronous style (fs.readFileSync) blocks the event loop and is acceptable only at startup (loading config or a TLS certificate) or in CLI scripts where there is nothing else to serve. Day 3 explained why: async fs calls run on the libuv thread pool so the main thread stays free.',
        },
        {
          kind: 'list',
          items: [
            'Import as: import { readFile, writeFile } from "node:fs/promises"; and import path from "node:path";. Use the node: prefix for built-ins.',
            'Paths are strings (or Buffers/URLs). Relative paths are resolved against process.cwd(), the directory the process was started from, not against the file containing the code.',
            'Almost every operation can fail for reasons outside your control: the file does not exist, permissions deny access, the disk is full, another process holds a lock on Windows. Always plan for errors.',
            'Container reality: on platforms like Kubernetes, Heroku or serverless the local disk is ephemeral and not shared between instances. Durable user files belong in object storage (S3-compatible) or a database; local disk is for temporary data and caches.',
          ],
        },
      ],
    },
    {
      id: 'path-module',
      title: 'node:path: building and parsing paths correctly',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'Never concatenate paths with "+" or template strings. Windows uses backslashes and drive letters; POSIX uses forward slashes; both have rules for duplicate separators, "." and "..". node:path implements the rules for the platform your code runs on (path.posix and path.win32 force a specific flavor, which is also handy for deterministic tests).',
        },
        {
          kind: 'list',
          items: [
            'path.join(...parts): concatenates segments with the platform separator and normalizes the result (removes duplicate separators and resolves . and ..). Does not make the path absolute.',
            'path.resolve(...parts): processes segments from right to left until it builds an absolute path, prepending process.cwd() if needed. An absolute segment discards everything to its left.',
            'path.normalize, path.relative(from, to), path.isAbsolute, path.sep.',
            'path.basename(p, ext?), path.dirname(p), path.extname(p) and path.parse(p) (which returns root, dir, base, ext and name) take paths apart; path.format does the reverse.',
            'URLs: file URLs (file:///...) are what import.meta.url contains. Convert with fileURLToPath and pathToFileURL from node:url. Do not confuse them with HTTP URL paths.',
          ],
        },
        {
          kind: 'code',
          example: {
            title: 'join, resolve, relative and parse (paths.js)',
            language: 'javascript',
            code: `import path from 'node:path';

console.log(path.posix.join('/app', 'src', '..', 'data', 'users.json'));
console.log(path.posix.resolve('/app', 'logs', '/var/tmp', 'a.txt'));
console.log(path.posix.basename('/a/b/report.final.csv'));
console.log(path.posix.extname('/a/b/report.final.csv'));
console.log(path.posix.basename('/a/b/report.final.csv', '.csv'));
console.log(path.posix.dirname('/a/b/report.final.csv'));
console.log(JSON.stringify(path.posix.parse('/home/u/file.txt')));
console.log(path.posix.relative('/srv/app/src', '/srv/app/dist/index.js'));
console.log(path.posix.normalize('/a//b/../c/./d.txt'));

// path.posix is used so the output is identical on every OS.
// With plain "path" on Windows the same kind of call produces backslash paths: path.win32.join('C:\\\\app', 'src', '..', 'data', 'users.json') is C:\\app\\data\\users.json.`,
            expectedOutput: `/app/data/users.json
/var/tmp/a.txt
report.final.csv
.csv
report.final
/a/b
{"root":"/","dir":"/home/u","base":"file.txt","ext":".txt","name":"file"}
../dist/index.js
/a/c/d.txt`,
          },
        },
        {
          kind: 'paragraph',
          text:
            'Notice the second line: path.resolve("/app", "logs", "/var/tmp", "a.txt") returns /var/tmp/a.txt, because the absolute segment "/var/tmp" resets the base. This is exactly the behavior that causes path traversal vulnerabilities when a user-supplied value is passed as a later segment. Also note extname only returns the part after the last dot (".csv", not ".final.csv") and returns an empty string for dotfiles such as ".gitignore".',
        },
      ],
    },
    {
      id: 'cwd-vs-source',
      title: 'Current directory vs source directory',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'The single most common file bug for newcomers: readFile("data/x.json") (or path.join("data", "x.json")) works when you run node src/app.js from the project root and fails when a teammate runs it from src/, or when systemd starts it from "/". Relative paths passed to fs are relative to process.cwd(), which depends on how the process was launched. Frontend analogy: import "./x.json" is relative to the source file and the bundler resolves it at build time; fs.readFile("./x.json") is relative to wherever the server was started.',
        },
        {
          kind: 'list',
          items: [
            'For files that ship with your code (templates, SQL files, JSON schemas) anchor to the module location: path.join(import.meta.dirname, "templates", "welcome.html") in ESM (Node 20.11+), or __dirname in CommonJS. For older ESM: path.dirname(fileURLToPath(import.meta.url)).',
            'For files supplied by the operator (uploads directory, log directory, data directory) take an absolute path from configuration (process.env.UPLOAD_DIR) and validate it at startup. Do not guess from cwd.',
            'For user-supplied command-line paths (node convert.js input.csv) resolving against process.cwd() is correct, because the user typed the path relative to their shell location.',
            'After bundling or compiling (dist/ folder), source-relative paths change. Copy assets during the build, or reference them relative to the compiled file, and test the built artifact, not just the TypeScript sources.',
          ],
        },
      ],
    },
    {
      id: 'reading-writing',
      title: 'Reading, writing and listing with fs/promises',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'The core calls are readFile, writeFile, appendFile, mkdir, readdir, stat, rename, copyFile, rm and the ability to open a FileHandle for fine-grained control. If you do not pass an encoding, readFile returns a Buffer (bytes); pass "utf8" to get a string. Every one of these returns a Promise that rejects with an Error whose code property names the failure.',
        },
        {
          kind: 'list',
          items: [
            'writeFile replaces the file (flag "w"); with { flag: "a" } or appendFile it appends; with { flag: "wx" } it fails with EEXIST if the file already exists, which is the correct way to "create only if absent" atomically.',
            'mkdir(dir, { recursive: true }) creates all missing parents and does not fail if the directory exists. rm(path, { recursive: true, force: true }) deletes files or whole trees and ignores a missing target. Use rm, not the deprecated rmdir recursive form.',
            'readdir(dir, { withFileTypes: true }) returns Dirent objects so you can tell files from directories without a separate stat call per entry; { recursive: true } walks the whole tree (Dirent.parentPath is available from Node 20.12/21.4; older versions use .path).',
            'stat vs lstat: stat follows symbolic links, lstat describes the link itself. stat gives size, mtime, isFile(), isDirectory().',
            'mkdtemp(prefix) creates a unique temporary directory; combine with os.tmpdir() and clean up in a finally block.',
            'access() or stat() followed by an action is a race (time-of-check to time-of-use): the file can change between the two calls. Prefer to attempt the operation and handle the error code.',
          ],
        },
        {
          kind: 'code',
          example: {
            title: 'Atomic config persistence with error codes (settings.ts)',
            language: 'typescript',
            code: `import { mkdtemp, open, readFile, rename, readdir, rm, stat } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';

interface Settings {
  theme: string;
  retries: number;
}

// Write to a unique temporary sibling, then rename. Readers see the old file or the new file, never half of one.
// Visibility is atomic; crash durability needs durable = true (fsync the file, then the directory after rename).
async function saveAtomic(file: string, data: Settings, durable = false): Promise<void> {
  const temp = file + '.' + randomUUID() + '.tmp'; // unique per writer, so two writers never share a temp file
  const handle = await open(temp, 'wx'); // wx: create exclusively; fail rather than reuse someone else's file
  try {
    try {
      await handle.writeFile(JSON.stringify(data, null, 2), 'utf8');
      if (durable) await handle.sync(); // flush the completed contents before they become visible
    } finally {
      await handle.close();
    }
    await rename(temp, file);
  } catch (error) {
    await rm(temp, { force: true }); // clean up the partial temp file on failure
    throw error;
  }
  if (durable && process.platform !== 'win32') {
    // POSIX only: make the rename itself durable by syncing the parent directory
    const directory = await open(path.dirname(file), 'r');
    try {
      await directory.sync();
    } finally {
      await directory.close();
    }
  }
}

async function loadSettings(file: string, fallback: Settings): Promise<Settings> {
  try {
    return JSON.parse(await readFile(file, 'utf8')) as Settings;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return fallback;
    throw error; // permission problems or invalid JSON must not be hidden
  }
}

const dir = await mkdtemp(path.join(tmpdir(), 'settings-'));
try {
  const file = path.join(dir, 'settings.json');
  console.log(await loadSettings(file, { theme: 'light', retries: 1 }));
  await saveAtomic(file, { theme: 'dark', retries: 3 }, true);
  console.log(await loadSettings(file, { theme: 'light', retries: 1 }));
  console.log(await readdir(dir));
  const info = await stat(file);
  console.log(info.isFile(), info.size > 0);
} finally {
  await rm(dir, { recursive: true, force: true });
}`,
            expectedOutput: `{ theme: 'light', retries: 1 }
{ theme: 'dark', retries: 3 }
[ 'settings.json' ]
true true`,
          },
        },
        {
          kind: 'paragraph',
          text:
            'Why the temp-file-and-rename dance? writeFile truncates the target and then writes. If the process crashes or another process reads in the middle, the file is empty or half-written. rename within the same file system is atomic on POSIX: the path points at either the complete old content or the complete new content. Two details make the pattern safe. First, the temp file must be unique per writer and created exclusively (wx): a fixed name like settings.json.tmp is shared by concurrent writers, so one can still be writing the file that another has just renamed into place, which is worse than a last-writer-wins update. Second, atomic visibility is not the same as durability. After a power loss the rename can survive without the data, or vanish. For durable replacement on POSIX file systems, fsync the completed temp file before the rename and fsync the parent directory after it (the example does both when durable is true; opening a directory to sync it is not supported on Windows). For most application configs atomic visibility alone is the pragmatic choice. On Windows, rename over a file that another process has open can fail with EPERM or EBUSY, so be ready to retry. Databases (Day 18+) exist partly to solve these problems for you; do not build a database out of JSON files for anything concurrent.',
        },
        {
          kind: 'paragraph',
          text:
            'Concurrency caveat: two requests that each do read-modify-write on the same JSON file will overwrite each other (the lost-update problem from Day 3, now with a disk in the middle). Serialize writers through a single in-process queue, use a lock file with the wx flag, or choose a real store.',
        },
      ],
    },
    {
      id: 'errors-and-codes',
      title: 'File-system errors and what to do with them',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'Node errors from system calls are Error objects with extra fields: code (a stable string such as ENOENT), errno, syscall and path. Branch on code, never on message text, which varies by platform and Node version. In TypeScript the type is NodeJS.ErrnoException; error in a catch block is unknown, so narrow or assert deliberately.',
        },
        {
          kind: 'list',
          items: [
            'ENOENT: no such file or directory. Often expected (optional config) and should become a default or a 404, not a crash.',
            'EEXIST: already exists (mkdir without recursive, writeFile with wx, symlink).',
            'EACCES / EPERM: permission denied. Usually a deployment problem (wrong user in the container); log it with the path and fail clearly.',
            'EISDIR / ENOTDIR: you treated a directory as a file or vice versa. Often a path built from user input.',
            'ENOTEMPTY: rmdir on a non-empty directory. EMFILE / ENFILE: too many open files; caused by leaking file handles or opening thousands of files concurrently, so bound concurrency.',
            'ENOSPC: disk full. Production services should alert on disk usage before it happens; logs are a frequent cause (Day 27).',
          ],
        },
        {
          kind: 'paragraph',
          text:
            'Mapping to HTTP: a missing resource requested by the client maps to 404, a client-supplied path outside the allowed root maps to 400 or 403 (and should be logged), while ENOSPC, EACCES for your own data directory and EMFILE are server faults: 500 or 503. Do not leak absolute server paths or raw error messages in responses.',
        },
      ],
    },
    {
      id: 'path-traversal',
      title: 'Security: path traversal and symlinks',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'Any time a path is built from user input, an attacker will try "../../etc/passwd", absolute paths, encoded variants and null bytes. This vulnerability (path traversal, CWE-22) has leaked source code, credentials and customer data from many production systems, usually in "download file" and "upload filename" endpoints. The defence has three parts: do not use the user\'s string as a path when you can avoid it (store files under generated IDs and keep the original name as metadata), resolve against a fixed root and verify the result is still inside that root, and keep the process\'s file permissions minimal.',
        },
        {
          kind: 'code',
          example: {
            title: 'Contain a user path inside a root directory (safe-path.ts)',
            language: 'typescript',
            code: `import path from 'node:path';

const p = path.posix; // use plain "path" in real code; posix keeps the output stable here

export function resolveInside(root: string, userPath: string): string {
  const base = p.resolve(root);
  const target = p.resolve(base, userPath);
  const relative = p.relative(base, target);
  if (relative === '..' || relative.startsWith('..' + p.sep) || p.isAbsolute(relative)) {
    throw new Error('Path escapes root: ' + userPath);
  }
  return target;
}

console.log(resolveInside('/srv/uploads', 'avatars/ada.png'));
for (const attempt of ['../etc/passwd', 'a/../../secret', '/etc/passwd']) {
  try {
    console.log(resolveInside('/srv/uploads', attempt));
  } catch (error) {
    console.log((error as Error).message);
  }
}`,
            expectedOutput: `/srv/uploads/avatars/ada.png
Path escapes root: ../etc/passwd
Path escapes root: a/../../secret
Path escapes root: /etc/passwd`,
          },
        },
        {
          kind: 'list',
          items: [
            'Why not target.startsWith(base)? "/srv/uploads-private/x" starts with "/srv/uploads". Comparing via path.relative (or checking base + separator) avoids that prefix bug.',
            'Symlinks: the check above is purely textual. If a symlink inside the root points outside it, resolve() will not notice. For stronger guarantees call fs.realpath on the target (and the root) and compare the real paths, or forbid symlinks in upload directories. That realpath check is only trustworthy when nobody untrusted can change the directory between the check and the later open: lookup and open are not atomic, so an attacker who can create or swap symlinks there can win the race (time-of-check to time-of-use). Make the service, not the uploader, the owner of the root (no untrusted writes to the tree except through your own code), and where it matters check the file you actually opened (open it, then fstat the handle) rather than only the path. A lexical path check is not filesystem authorization.',
            'Reject null bytes (Node throws ERR_INVALID_ARG_VALUE for them in fs calls) and decode URL-encoded input once, before validation, never after.',
            'Prefer allow-lists: restrict file names to /^[a-zA-Z0-9._-]+$/ or look files up by ID in a database. Serve user-uploaded content from a separate domain or object storage with a safe Content-Type.',
          ],
        },
      ],
    },
    {
      id: 'large-files-and-trees',
      title: 'Directories, trees and large files',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'readFile loads the entire file into memory (as a Buffer or string). That is perfect for a 5 KB JSON file and a memory bomb for a 4 GB log or a video upload: ten concurrent requests could exhaust the heap and crash the process. For big files use streams (createReadStream, createWriteStream and pipeline) so memory stays constant; that is the subject of Day 5. As a rule of thumb, if the size is unbounded or user-controlled, stream it.',
        },
        {
          kind: 'code',
          example: {
            title: 'Recursive listing with Dirent (list-files.ts)',
            language: 'typescript',
            code: `import { mkdtemp, mkdir, writeFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

async function listFiles(root: string): Promise<string[]> {
  const entries = await readdir(root, { withFileTypes: true, recursive: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
    .sort();
}

const root = await mkdtemp(path.join(tmpdir(), 'tree-'));
try {
  await mkdir(path.join(root, 'logs', '2026'), { recursive: true });
  await writeFile(path.join(root, 'readme.txt'), 'hi');
  await writeFile(path.join(root, 'logs', 'app.log'), 'a');
  await writeFile(path.join(root, 'logs', '2026', 'jan.log'), 'b');
  console.log(await listFiles(root));
} finally {
  await rm(root, { recursive: true, force: true });
}`,
            expectedOutput: `[ 'logs/2026/jan.log', 'logs/app.log', 'readme.txt' ]`,
          },
        },
        {
          kind: 'list',
          items: [
            'Real-world: log rotation, report export (write to a temp file then upload and delete), import jobs that scan an inbox directory, static file serving (Day 7), thumbnail generation and cleanup of expired temp files via a scheduled job.',
            'Watching files: fs.watch and node --watch use OS notifications; they are inconsistent across platforms (duplicate events, missing filenames) so treat events as hints and re-read state rather than trusting event types.',
            'Permissions and ownership: containers often run as a non-root user. A directory created by root in the Dockerfile may be unwritable at runtime; set ownership with chown during the image build.',
            'Cleanup discipline: always remove temp files in finally blocks, and use a dedicated directory per request/job (mkdtemp) so cleanup is a single rm -r.',
          ],
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-04-ex1',
      prompt:
        'Predict the output on a POSIX system of path.join("/a", "b", "../c", "d.txt") and path.resolve("/a", "b", "../c", "/d", "e.txt"). Explain why the second differs in kind from the first.',
      solution: {
        explanation:
          'join concatenates and normalizes: /a/b/../c/d.txt becomes /a/c/d.txt. resolve works from right to left until it has an absolute path: "e.txt" is relative, so it looks left; "/d" is absolute, so everything before it is ignored and the result is /d/e.txt. The result of resolve is always absolute and absolute segments override earlier ones, while join never makes anything absolute by itself and simply glues segments. This asymmetry is why untrusted segments must never be passed to resolve without a containment check.',
        example: {
          title: 'Check it',
          language: 'javascript',
          code: `import path from 'node:path';
console.log(path.posix.join('/a', 'b', '../c', 'd.txt'));
console.log(path.posix.resolve('/a', 'b', '../c', '/d', 'e.txt'));`,
          expectedOutput: `/a/c/d.txt
/d/e.txt`,
        },
      },
    },
    {
      id: 'day-04-ex2',
      prompt:
        'Write async function appendLine(file, line) that appends a line to a log file, creating the file if needed, and async function readLastLines(file, n) that returns the last n lines. Then explain what is wrong with readLastLines for a 2 GB log and sketch a better approach.',
      solution: {
        explanation:
          'appendFile creates the file when it does not exist and appends atomically for small writes. readLastLines can split the whole file by newline and slice the end, but that loads all 2 GB into memory (and decodes it as a string), which risks an out-of-memory crash and blocks the loop during split. A better approach for big files is to open a FileHandle, stat the size, and read backwards in chunks (for example 64 KB) from the end until you have collected n newline characters, or to stream the file forwards with readline and keep a ring buffer of the last n lines, which uses constant memory but must scan the whole file. In production logs are normally queried in a log system rather than via the app.',
        example: {
          title: 'Simple version for small files',
          language: 'typescript',
          code: `import { appendFile, readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

async function appendLine(file: string, line: string): Promise<void> {
  await appendFile(file, line + '\\n', 'utf8');
}

async function readLastLines(file: string, n: number): Promise<string[]> {
  if (!Number.isInteger(n) || n < 0) throw new RangeError('n must be a nonnegative integer');
  if (n === 0) return [];
  const text = await readFile(file, 'utf8');
  if (text === '') return [];
  const lines = text.split(/\\r?\\n/);
  if (lines.at(-1) === '') lines.pop(); // a final delimiter, not an extra line
  return lines.slice(-n);
}

const dir = await mkdtemp(path.join(tmpdir(), 'log-'));
try {
  const file = path.join(dir, 'app.log');
  for (const line of ['one', 'two', 'three', 'four']) await appendLine(file, line);
  console.log(await readLastLines(file, 2));
} finally {
  await rm(dir, { recursive: true, force: true });
}`,
          expectedOutput: `[ 'three', 'four' ]`,
        },
      },
    },
    {
      id: 'day-04-ex3',
      prompt:
        'An endpoint serves GET /files/:name from the directory ./uploads using fs.readFile(path.join("uploads", name)). List three concrete attacks or failures, then redesign the lookup.',
      solution: {
        explanation:
          'Problems: (1) traversal with name = "../.env" or an encoded %2e%2e%2f sequence reads files outside uploads; (2) the relative "uploads" depends on process.cwd(), so the endpoint breaks or reads a different directory when the service is started elsewhere; (3) readFile on a huge file loads it entirely into memory (denial of service), and an error message that includes the absolute path leaks server layout. Also a symlink in uploads could point outside. A realpath or stat check helps only if untrusted parties cannot modify the directory between that check and the open (lookup and open are not atomic), so the service should control the root\'s ownership and permissions, and ideally verify the handle it actually opened (fstat) instead of trusting the earlier path check; a lexical containment check is not filesystem authorization. Redesign: configure an absolute UPLOAD_DIR at startup, look the file up by an ID or validate the name against an allow-list regex, resolve it with a containment check (and optionally realpath), stat it to confirm it is a regular file within a size limit, and stream it with the correct Content-Type, returning a generic 404 for anything missing or rejected.',
        example: {
          title: 'Validated lookup sketch',
          language: 'typescript',
          code: `import path from 'node:path';

const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;

export function uploadPath(uploadDir: string, name: string): string | null {
  if (!SAFE_NAME.test(name)) return null;
  const root = path.resolve(uploadDir);
  const target = path.join(root, name);
  return path.dirname(target) === root ? target : null;
}

console.log(uploadPath('/srv/uploads', 'photo.png'));
console.log(uploadPath('/srv/uploads', '../.env'));
console.log(uploadPath('/srv/uploads', 'a/b.png'));`,
          expectedOutput: `/srv/uploads/photo.png   (on POSIX; on Windows a drive-letter path with backslashes)
null
null`,
        },
      },
    },
    {
      id: 'day-04-ex4',
      prompt:
        'Why is "if (await exists(file)) { await unlink(file) }" a bug in a concurrent server, and what is the idiomatic replacement?',
      solution: {
        explanation:
          'Between the existence check and the unlink another request or process can delete the file, so unlink throws ENOENT despite the check (a time-of-check to time-of-use race). The check also costs an extra system call. The idiomatic fix is to perform the operation and treat ENOENT as success, or use rm(file, { force: true }), which ignores a missing target. The same principle applies to "check then mkdir", "check then create" (use wx) and "check permissions then read" (just read and handle EACCES).',
        example: {
          title: 'Ignore ENOENT explicitly',
          language: 'typescript',
          code: `import { unlink } from 'node:fs/promises';

async function removeIfPresent(file: string): Promise<boolean> {
  try {
    await unlink(file);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw error;
  }
}

console.log(await removeIfPresent('/definitely/not/here.txt'));`,
          expectedOutput: `false`,
        },
      },
    },
  ],
  commonMistakes: [
    {
      mistake:
        'Building paths with string concatenation or template literals ("./data/" + name) and relying on the current working directory.',
      correction:
        'Use path.join/path.resolve, anchor source-relative files to import.meta.dirname (or __dirname in CommonJS), and take operator-controlled directories as absolute paths from configuration.',
    },
    {
      mistake:
        'Passing user input to path.join/resolve and reading the result without verifying it stays inside an intended root directory.',
      correction:
        'Resolve against a fixed root, compare with path.relative (not startsWith), consider realpath for symlinks, validate names with an allow-list, and prefer opaque generated IDs for stored files.',
    },
    {
      mistake:
        'Using readFileSync, writeFileSync or existsSync inside request handlers, or loading large files fully into memory with readFile.',
      correction:
        'Use fs/promises in handlers, stream large or unbounded files with pipeline, and keep sync calls to startup code and CLI scripts.',
    },
    {
      mistake:
        'Checking with exists/access before acting and assuming the state will not change (check-then-act races), or parsing error messages to detect conditions.',
      correction:
        'Attempt the operation and handle error.code (ENOENT, EEXIST, EACCES). Use flags like wx for create-if-absent and rm({ force: true }) for delete-if-present.',
    },
    {
      mistake:
        'Overwriting important files in place with writeFile so a crash or concurrent reader sees truncated data.',
      correction:
        'Write to a temporary file in the same directory and rename it over the target; serialize concurrent writers or use a database when several requests update the same data.',
    },
  ],
  interviewQuestions: [
    {
      id: 'day-04-q1',
      topic: 'node-runtime',
      question: 'What is the difference between path.join and path.resolve?',
      answer:
        'path.join concatenates its segments with the platform separator and normalizes the result (collapsing duplicate separators and resolving "." and ".."), but the result may stay relative. path.resolve processes segments from right to left until it forms an absolute path, using process.cwd() as the base if none of the segments is absolute, and it always returns an absolute, normalized path; an absolute segment discards everything to its left. For example on POSIX join("/a", "/b") is "/a/b" while resolve("/a", "/b") is "/b". Use join to compose known path parts and resolve when you need an absolute path, such as the root for a containment check. Because resolve lets an absolute user-provided segment override the base, never pass untrusted input without validating the result.',
    },
    {
      id: 'day-04-q2',
      topic: 'node-runtime',
      question:
        'Why should you avoid fs.readFileSync in a server, and when is it acceptable? What about reading very large files?',
      answer:
        'Synchronous calls block the single JavaScript thread until the disk operation finishes, so no other request, timer or health check can be processed in the meantime; under load this multiplies latency across all clients. Use node:fs/promises (executed on the libuv thread pool) in request paths. Sync APIs are acceptable at process startup and in one-shot CLI scripts. Even async readFile buffers the entire content in memory. For large files use createReadStream with pipeline to respect backpressure. Each stage has its own buffering threshold, not a hard cap on total memory; enforce size and concurrency limits separately.',
    },
    {
      id: 'day-04-q3',
      topic: 'http-and-apis',
      question: 'How do you prevent path traversal in an endpoint that serves or stores files by user-provided name?',
      answer:
        'Treat the name as untrusted. Best practice is to avoid using it as a path: store files under generated IDs (UUIDs) in a configured absolute directory and keep the original name only as metadata. If a name must be used, validate it against an allow-list pattern, resolve it against the fixed root with path.resolve, then check that path.relative(root, target) neither starts with ".." nor is absolute (do not rely on a plain startsWith string check, which is fooled by sibling directories such as /srv/uploads-private). Because symlinks can escape a textual check, compare fs.realpath results or disallow symlinks. Run the service with least-privilege file permissions, set a maximum size, return a generic 404 for rejected input, log suspicious attempts, and never reveal absolute paths in errors.',
    },
    {
      id: 'day-04-q4',
      topic: 'node-runtime',
      question: 'How would you safely update a configuration or data file so readers never see partial content?',
      answer:
        'Write the new content to a uniquely named temporary file in the same directory (same file system), created exclusively so concurrent writers never share it, then rename it over the target and remove the temp file if anything fails. On POSIX, rename is atomic: the path refers either to the old complete file or the new complete file, so concurrent readers never observe a truncated file. That is atomic visibility, not crash durability: for durability fsync the completed temp file before the rename and fsync the parent directory after it, on file systems that support it. Separately, read-modify-write cycles from several writers still lose updates (a lock via the wx flag, a single writer process or queue is needed), because each writer starts from a stale read. For anything with concurrency, relations or durability requirements a database is the better tool. Also consider cleaning up stale temp files left by crashes and handling EXDEV (cross-device rename) by keeping the temp file next to the target.',
    },
    {
      id: 'day-04-q5',
      topic: 'node-runtime',
      question:
        'Your Node service intermittently fails with EMFILE: too many open files when processing a folder of 20,000 files. What happened and how do you fix it?',
      answer:
        'Each open file consumes a file descriptor and operating systems limit them per process (ulimit -n, often 1024 by default, higher in containers). Code such as Promise.all(files.map(f => readFile(f))) opens thousands of files concurrently and exceeds the limit. Fixes: bound concurrency (process in batches or with a limiter of, say, 16 to 64 at a time, as in the Day 3 mapLimit exercise), make sure handles opened with open() or createReadStream are always closed (finally, pipeline, stream.destroy), and avoid leaking descriptors in error paths. If the workload legitimately needs more, raise the descriptor limit for the service (systemd LimitNOFILE or container ulimits), but concurrency control is the real fix because disks and the libuv pool (4 threads by default) do not benefit from thousands of simultaneous operations.',
    },
  ],
} satisfies LessonContent;
