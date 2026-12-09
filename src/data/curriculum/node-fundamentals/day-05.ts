import type { LessonContent } from '../../../types';

export const content = {
  objectives: [
    'Explain what a Buffer is (a fixed-size block of raw bytes, a Uint8Array subclass) and why bytes, not strings, are the real currency of I/O.',
    'Convert between strings and bytes with explicit encodings (utf8, hex, base64, base64url) and explain why string length and byte length differ.',
    'Read and write binary fields (big/little endian integers) and slice buffers as views without copying.',
    'Describe the four stream types (Readable, Writable, Duplex, Transform), the two Readable modes, and the lifecycle events.',
    'Explain backpressure: highWaterMark, write() returning false, the drain event, and why ignoring it causes unbounded memory growth.',
    'Build stream chains with stream/promises pipeline, use async iteration over readables, and write a custom Transform that handles chunk boundaries correctly.',
    'Choose streams over buffering for files, uploads, downloads, compression and HTTP bodies, and handle errors and cleanup so no stream or file handle leaks.',
    'Relate Node streams to web streams (fetch response bodies) and to familiar frontend ideas such as ReadableStream, Blob and iterators.',
  ],
  sections: [
    {
      id: 'bytes-not-strings',
      title: 'Why bytes: the data underneath every I/O call',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'A socket, a file and a pipe do not carry strings. They carry bytes. A string is an interpretation of bytes under an encoding (almost always UTF-8 today). In the browser you rarely see this layer because fetch().json() and file.text() decode for you. In Node you work closer to the metal: when a request body arrives you get chunks of bytes, and it is your job (or your framework\'s) to assemble and decode them correctly.',
        },
        {
          kind: 'paragraph',
          text:
            'The Buffer class is Node\'s tool for raw bytes. Since Node 4 a Buffer is a subclass of Uint8Array, so everything you know about typed arrays (indexing, subarray, set, TypedArray iteration) works, and Buffer adds helpers: toString(encoding), write, readUInt32BE and friends, concat, compare, equals. Buffers have a fixed size once created and live outside the V8 heap (their memory is allocated by Node), so a large number of big buffers pressures the process RSS rather than the JavaScript heap limit.',
        },
        {
          kind: 'list',
          items: [
            'Buffer.from(string, encoding) encodes; buf.toString(encoding) decodes. The default encoding is utf8. Other common encodings: hex, base64, base64url (URL-safe variant used by JWTs), latin1, ascii, utf16le.',
            'Buffer.alloc(n) returns n zero-filled bytes (safe). Buffer.allocUnsafe(n) returns uninitialized memory that may contain old data: only use it when you immediately overwrite every byte.',
            'string.length counts UTF-16 code units, buffer.length counts bytes. "€" is 1 code unit but 3 bytes in UTF-8; many emoji are 2 code units and 4 bytes. Limits expressed in bytes (HTTP Content-Length, database column size, the 4 MB body limit) must use Buffer.byteLength(str).',
            'subarray (and the older slice) on a Buffer returns a view over the same memory: writes through one are visible in the other. Use Buffer.from(buf) or buf.slice then copy when you need independent data.',
            'Equality: buf.equals(other) or Buffer.compare compare contents; === compares identity. For secrets (HMACs, API tokens) use crypto.timingSafeEqual to avoid timing leaks.',
          ],
        },
        {
          kind: 'code',
          example: {
            title: 'Encodings, byte length and binary fields (buffers.js)',
            language: 'javascript',
            code: `const text = 'héllo €';
const buf = Buffer.from(text, 'utf8');

console.log('string length:', text.length, 'byte length:', buf.length);
console.log(buf.toString('hex'));
console.log(buf.toString('base64'));
console.log(Buffer.from('aMOpbGxvIOKCrA==', 'base64').toString('utf8'));

// A tiny binary header: 2-byte magic number + 4-byte length, both big-endian
const header = Buffer.alloc(6);
header.writeUInt16BE(0xcafe, 0);
header.writeUInt32BE(1024, 2);
console.log(header);
console.log(header.readUInt32BE(2));

// Cutting a multi-byte character in half produces garbage; joining restores it
const euro = Buffer.from('€'); // 3 bytes
console.log(euro.subarray(0, 2).toString('utf8') === '€');
console.log(Buffer.concat([euro.subarray(0, 2), euro.subarray(2)]).toString('utf8'));
console.log(buf instanceof Uint8Array);`,
            expectedOutput: `string length: 7 byte length: 10
68c3a96c6c6f20e282ac
aMOpbGxvIOKCrA==
héllo €
<Buffer ca fe 00 00 04 00>
1024
false
€
true`,
          },
        },
        {
          kind: 'paragraph',
          text:
            'The "split character" lines matter for streams. Data arrives in chunks whose boundaries are arbitrary and can fall in the middle of a UTF-8 sequence. If you call chunk.toString() on every chunk independently you will corrupt multi-byte characters at the seams (you will see the replacement character). Either collect Buffers and decode once, set the stream encoding with stream.setEncoding("utf8") (which uses a StringDecoder that holds incomplete bytes back), or decode with TextDecoder using { stream: true }.',
        },
      ],
    },
    {
      id: 'why-streams',
      title: 'Why streams: processing data in pieces',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'A stream is an abstraction for data that arrives over time, consumed in chunks. Instead of reading a 2 GB file into memory and then writing it to a socket, a stream reads 64 KB, writes it, reads the next 64 KB, and so on. Memory use is constant, the first byte reaches the client immediately (low time-to-first-byte), and work on early chunks overlaps with I/O on later ones. Streams power fs, net, http (requests and responses are streams), zlib, crypto hashes, process.stdin/stdout, and child process pipes.',
        },
        {
          kind: 'list',
          items: [
            'Readable: a source you read from (fs.createReadStream, http.IncomingMessage on a server, process.stdin). Emits "data" chunks and "end".',
            'Writable: a destination you write to (fs.createWriteStream, http.ServerResponse, process.stdout). You call write() and end().',
            'Duplex: both sides, independent (a TCP socket).',
            'Transform: a Duplex whose output is computed from its input (zlib.createGzip, crypto ciphers, your own parser).',
            'Chunk type: by default chunks are Buffers (or strings if an encoding is set). With objectMode: true a stream carries arbitrary JavaScript values (rows, events), counted by number of objects instead of bytes.',
            'Readable modes: flowing (data is pushed to "data" listeners as fast as possible) and paused (you pull with read()). Attaching a "data" listener or calling pipe/resume switches to flowing. In modern code you rarely touch modes: use pipeline or for await.',
          ],
        },
        {
          kind: 'paragraph',
          text:
            'Frontend comparison: the browser has the Streams API (ReadableStream, WritableStream, TransformStream) used by fetch response bodies, Blob.stream() and CompressionStream. Node has its own older stream implementation (node:stream) and also implements the web streams standard (node:stream/web); the two interoperate with Readable.fromWeb, Readable.toWeb and the fetch response body (response.body is a web ReadableStream). The mental model, chunks flowing through a pipeline with backpressure, is the same.',
        },
      ],
    },
    {
      id: 'backpressure',
      title: 'Backpressure: the reason streams are hard',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'Producers and consumers run at different speeds. A fast disk reads 1 GB/s while a mobile client downloads at 1 MB/s. If the producer ignores the difference, the unsent data piles up in memory: this is the classic way a streaming endpoint turns into an out-of-memory crash. Backpressure is the feedback mechanism that tells the producer to slow down.',
        },
        {
          kind: 'list',
          items: [
            'highWaterMark is a backpressure threshold, not a hard cap. On modern Node the generic defaults are 64 KiB for byte streams on non-Windows platforms, 16 KiB on Windows, and 16 objects in object mode. Specific streams can override these; check writableHighWaterMark or readableHighWaterMark on the instance.',
            'writable.write(chunk) returns a boolean. true means "buffer is below the limit, keep going"; false means "buffer is full, please stop". The data you just wrote is still accepted, but you should pause producing.',
            'After a false return the writable emits "drain" when its buffer has emptied below the limit. Resume writing then.',
            'readable.pipe(writable) and stream.pipeline implement this protocol for you: they pause the readable when write() returns false and resume on drain.',
            'Ignoring the return value is legal and dangerous: write() keeps buffering everything you give it, with no error, until memory runs out.',
          ],
        },
        {
          kind: 'code',
          example: {
            title: 'Honoring write() and drain by hand (backpressure.ts)',
            language: 'typescript',
            code: `import { Writable } from 'node:stream';
import { once } from 'node:events';

// Each chunk takes 5 ms to process. The 16-byte threshold can be crossed by an accepted chunk.
const sink = new Writable({
  highWaterMark: 16,
  write(_chunk, _encoding, callback) {
    setTimeout(callback, 5);
  },
});

let drains = 0;
for (let i = 0; i < 5; i++) {
  const hasRoom = sink.write('x'.repeat(10));
  console.log('write ' + i + ' returned ' + hasRoom + ', buffered bytes: ' + sink.writableLength);
  if (!hasRoom) {
    await once(sink, 'drain'); // stop producing until the consumer catches up
    drains++;
  }
}
sink.end();
await once(sink, 'finish');
console.log('finished after ' + drains + ' drain waits');`,
            expectedOutput: `write 0 returned true, buffered bytes: 10
write 1 returned false, buffered bytes: 20
write 2 returned true, buffered bytes: 10
write 3 returned false, buffered bytes: 20
write 4 returned true, buffered bytes: 10
finished after 2 drain waits`,
          },
        },
        {
          kind: 'paragraph',
          text:
            'Trace it: the first write (10 bytes) fits under 16, so it returns true. The second pushes the buffered total to 20, over the limit, so it returns false and the loop awaits "drain" before producing more. After the slow callbacks complete, the buffer empties, drain fires and the loop continues. Memory never holds more than about two chunks, no matter how many chunks the loop eventually writes. Remove the await and the buffer would grow to hold everything. In real code you would almost never write this loop; you would let pipeline do it. It is shown so that you know what pipeline does for you.',
        },
      ],
    },
    {
      id: 'pipeline-and-transforms',
      title: 'pipeline, async iteration and custom Transforms',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'Use pipeline from node:stream/promises to connect streams. Unlike calling .pipe() repeatedly, pipeline forwards errors: if any stream fails or is destroyed, pipeline destroys the streams that are still active (closing file descriptors, aborting sockets; readables that already ended and writables that already finished are left alone) and rejects its Promise. Destroying a request stream also destroys its socket, which matters when you still want to send an HTTP error response (see the upload limits below). With raw .pipe(), an error in the middle stream leaves the others open and leaks file handles, and without an error handler on each stream the process can crash on an "error" event. pipeline also accepts async generator functions as middle stages and an AbortSignal for cancellation (Day 6).',
        },
        {
          kind: 'paragraph',
          text:
            'Writing a Transform: implement transform(chunk, encoding, callback) and call this.push(output) zero or more times, then callback(). Implement flush(callback) to emit whatever is left when input ends. The difficult part is that chunk boundaries are arbitrary; a record, a line or a JSON document can be split across chunks, so you must buffer the partial remainder yourself, as in the example below.',
        },
        {
          kind: 'code',
          example: {
            title: 'A line-oriented CSV Transform in object mode (csv-rows.ts)',
            language: 'typescript',
            code: `import { Readable, Transform, Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { StringDecoder } from 'node:string_decoder';

interface Row {
  name: string;
  qty: number;
}

function toRow(line: string): Row {
  const [name, qty] = line.split(','); // restricted grammar: no quoted fields, no embedded commas
  return { name, qty: Number(qty) };
}

// Turns arbitrary byte chunks into complete lines, then lines into Row objects.
function csvToRows(): Transform {
  const decoder = new StringDecoder('utf8'); // holds back an incomplete multi-byte character
  let leftover = '';
  return new Transform({
    readableObjectMode: true,
    transform(chunk: Buffer, _encoding, callback) {
      const lines = (leftover + decoder.write(chunk)).split('\\n');
      leftover = lines.pop() ?? ''; // the last piece may be an incomplete line
      for (const line of lines) this.push(toRow(line));
      callback();
    },
    flush(callback) {
      leftover += decoder.end(); // emit any bytes the decoder was still holding
      if (leftover !== '') this.push(toRow(leftover));
      callback();
    },
  });
}

let total = 0;
// Byte chunks that split a line ("ban|ana") and split the two bytes of "é" in "José".
const bytes = Buffer.from('apple,3\\nbanana,5\\nJosé,2');
const cut = bytes.indexOf(0xc3) + 1; // between the two bytes of é
const source = Readable.from([bytes.subarray(0, 11), bytes.subarray(11, cut), bytes.subarray(cut)]);
const collect = new Writable({
  objectMode: true,
  write(row: Row, _encoding, callback) {
    total += row.qty;
    console.log('row', row);
    callback();
  },
});

await pipeline(source, csvToRows(), collect);
console.log('total quantity:', total);`,
            expectedOutput: `row { name: 'apple', qty: 3 }
row { name: 'banana', qty: 5 }
row { name: 'José', qty: 2 }
total quantity: 10`,
          },
        },
        {
          kind: 'paragraph',
          text:
            'Notice the source delivers "ban" and "ana,5" in different chunks, yet the output row is correctly "banana", and the two bytes of "é" arrive in different chunks, yet the name is correctly "José". Calling chunk.toString("utf8") on each chunk would turn the halves of é into replacement characters; the StringDecoder holds the first byte back until the second arrives, and decoder.end() in flush() releases anything still pending. Without the leftover logic you would emit corrupted rows. (Simplification: this grammar has no quoted fields. A real CSV parser must handle quoted fields containing commas and newlines; use a vetted library for production CSV and keep this pattern for your own simple formats.)',
        },
        {
          kind: 'list',
          items: [
            'for await (const chunk of readable) consumes a stream with automatic backpressure, because the loop body must finish before the next chunk is pulled. It is the easiest way to process a stream sequentially and it cleans up when you break or throw.',
            'Readable.from(iterable) turns arrays and (async) generators into streams: handy for tests and for producing a streamed CSV response from a database cursor.',
            'Async generators as pipeline stages: pipeline(source, async function* (chunks) { for await (const c of chunks) yield transform(c); }, destination). Often clearer than subclassing Transform.',
            'Object mode counts objects, so highWaterMark: 16 means 16 rows buffered; use it for parsing pipelines, but remember each object may be large.',
          ],
        },
      ],
    },
    {
      id: 'files-and-http',
      title: 'Real-world: files, compression and HTTP',
      blocks: [
        {
          kind: 'paragraph',
          text:
            'The same primitives solve very different backend problems. Serving a large download: createReadStream(file) piped to the HTTP response. Handling an upload: the request is a Readable, so pipe it into a createWriteStream (with a size cap) or into object storage without ever holding the whole file. Compressing logs: read, gzip, write. Exporting a million database rows to CSV: stream rows from a cursor, transform each to a line, pipe to the response so the first line arrives immediately and memory stays flat. Proxying: pipe the upstream response body to your client response.',
        },
        {
          kind: 'code',
          example: {
            title: 'Gzip a file with pipeline, verify, and see error cleanup (gzip.ts)',
            language: 'typescript',
            code: `import { createReadStream, createWriteStream } from 'node:fs';
import { mkdtemp, writeFile, stat, rm } from 'node:fs/promises';
import { Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGzip, createGunzip } from 'node:zlib';
import { tmpdir } from 'node:os';
import path from 'node:path';

const dir = await mkdtemp(path.join(tmpdir(), 'gzip-'));
try {
  const original = path.join(dir, 'events.log');
  const compressed = original + '.gz';
  await writeFile(original, 'GET /health 200\\n'.repeat(50000));

  await pipeline(createReadStream(original), createGzip(), createWriteStream(compressed));

  const [a, b] = await Promise.all([stat(original), stat(compressed)]);
  console.log('original bytes:', a.size);
  console.log('smaller after gzip:', b.size < a.size / 10);

  // Round trip: count bytes coming out of gunzip without holding the file in memory.
  // This leg also uses pipeline, so a corrupt or missing file cleans up the same way.
  let restored = 0;
  const counter = new Writable({
    write(chunk: Buffer, _encoding, callback) {
      restored += chunk.length;
      callback();
    },
  });
  await pipeline(createReadStream(compressed), createGunzip(), counter);
  console.log('restored bytes:', restored);

  // A failure in one stage rejects pipeline and destroys the stages that are still active
  try {
    await pipeline(
      createReadStream(path.join(dir, 'missing.log')),
      createGzip(),
      createWriteStream(path.join(dir, 'x.gz')),
    );
  } catch (error) {
    console.log('pipeline failed with', (error as NodeJS.ErrnoException).code);
  }
} finally {
  await rm(dir, { recursive: true, force: true });
}`,
            expectedOutput: `original bytes: 800000
smaller after gzip: true
restored bytes: 800000
pipeline failed with ENOENT`,
          },
        },
        {
          kind: 'list',
          items: [
            'Upload limits: count bytes as they arrive, stop buffering and delete the partial output when the limit is exceeded, and answer 413; never trust Content-Length alone because it can be absent (chunked encoding) or false. Destroying the request destroys its socket, so the client may see a connection reset instead of your 413. If you want the client to receive the status, keep the socket alive until the response is written (exercise 4), then discard a bounded amount of the remaining body. Intentionally resetting an abusive client is a separate, valid choice; just do not call it a 413.',
            'Downloads: set Content-Type and, when known, Content-Length; support Range requests for media; handle the client disconnecting (the response emits "close") so the file stream is destroyed. pipeline does this when given the response.',
            'JSON APIs: res.json() style helpers buffer the full body. That is fine for small payloads; for huge exports use NDJSON (one JSON object per line) or CSV streaming.',
            'Memory limits in containers are strict. A service with a 512 MB limit that buffers a few 200 MB uploads will be OOM-killed by the kernel with no JavaScript stack trace. Watch RSS, not only heapUsed, because Buffers are off-heap.',
            'Hashing while streaming: pipe a file through crypto.createHash("sha256") (a Transform-like Writable) to checksum arbitrarily large files in constant memory.',
          ],
        },
      ],
    },
    {
      id: 'stream-lifecycle',
      title: 'Lifecycle, errors and cleanup',
      blocks: [
        {
          kind: 'list',
          items: [
            'Readable events: data, end (no more data), close (underlying resource released), error. Writable events: drain, finish (all data flushed after end()), close, error. A stream may emit close without end if it was destroyed.',
            'Every stream is an EventEmitter: an unhandled "error" event throws and, uncaught, crashes the process (Day 6). pipeline attaches handlers for you; with manual wiring attach an error listener to every stream.',
            'destroy(err) releases resources immediately and emits close; use it when a client disconnects or a limit is exceeded. A destroyed stream cannot be reused.',
            'finished(stream) from stream/promises resolves when a stream is done and rejects on error, useful to await completion of a stream that is not part of a pipeline.',
            'Do not mix paradigms carelessly: calling read() while also having a "data" listener, or adding a "data" listener after the data has already flowed, loses chunks.',
          ],
        },
        {
          kind: 'paragraph',
          text:
            'Rule of thumb for this course: whenever you move more than a few megabytes, or an amount a client controls, from one place to another, use pipeline with streams, give it an AbortSignal, and let it handle errors and backpressure. Day 7 uses this to stream HTTP bodies, and Day 6 shows how cancellation reaches through the chain.',
        },
      ],
    },
  ],
  exercises: [
    {
      id: 'day-05-ex1',
      prompt:
        'Without running it, how many bytes and how many "length" units are in "Ünïcödé 🚀" when encoded as UTF-8 and when measured by string.length? Which one must you use to enforce a 20-byte database column limit, and how would you safely truncate to 20 bytes without cutting a character in half?',
      solution: {
        explanation:
          'JavaScript string.length counts UTF-16 code units: the seven letters of "Ünïcödé" are one unit each (7), the space is 1 and the rocket emoji is a surrogate pair (2), so length is 10. In UTF-8 the four accented letters (Ü, ï, ö, é) take 2 bytes each (8 bytes) and the three plain letters (n, c, d) take 1 byte each (3 bytes), which makes 11 bytes for the word; the space adds 1 and the emoji takes 4, for a total of 16 bytes. Use Buffer.byteLength for byte limits. To truncate safely, iterate by code point (for...of) and add characters while their cumulative byte length stays within the limit; alternatively take the first N bytes, decode with TextDecoder and drop a trailing U+FFFD replacement character. Cutting at a fixed byte offset can leave half of a multi-byte sequence.',
        example: {
          title: 'Truncate by whole characters',
          language: 'typescript',
          code: `function truncateBytes(text: string, maxBytes: number): string {
  let used = 0;
  let out = '';
  for (const character of text) { // iterates by code point, not by UTF-16 unit
    const size = Buffer.byteLength(character, 'utf8');
    if (used + size > maxBytes) break;
    used += size;
    out += character;
  }
  return out;
}

const s = 'Ünïcödé 🚀';
console.log(s.length, Buffer.byteLength(s));
console.log(truncateBytes(s, 12), Buffer.byteLength(truncateBytes(s, 12)));`,
          expectedOutput: `10 16
Ünïcödé  12`,
        },
      },
    },
    {
      id: 'day-05-ex2',
      prompt:
        'Convert this memory-hungry handler into a streaming one: const data = await readFile(file); res.end(data). Include error handling for a missing file and for the client disconnecting mid-download.',
      solution: {
        explanation:
          'readFile buffers the whole file, so memory use equals file size times concurrent downloads. Stream instead: stat the file first (to return 404 before sending headers and to set Content-Length), then pipeline(createReadStream(file), res). pipeline destroys the file stream when the response closes early (client disconnect) and destroys the response on a read error, so no file descriptor leaks. Because headers may already be sent when a mid-stream error happens, you cannot change the status code then; the correct behaviour is to destroy the connection so the client sees an aborted transfer rather than a truncated file that looks complete.',
        example: {
          title: 'Streaming download handler',
          language: 'typescript',
          code: `import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import type { ServerResponse } from 'node:http';

export async function sendFile(file: string, res: ServerResponse): Promise<void> {
  let size: number;
  try {
    size = (await stat(file)).size;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
      return;
    }
    throw error;
  }
  res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': size });
  try {
    await pipeline(createReadStream(file), res);
  } catch {
    res.destroy(); // headers already sent: abort so the client does not think the file is complete
  }
}
console.log('sendFile defined');`,
          expectedOutput: `sendFile defined`,
        },
      },
    },
    {
      id: 'day-05-ex3',
      prompt:
        'Write a Transform (or async generator stage) that upper-cases text and use pipeline to connect Readable.from(["hello ", "world\\n"]) to process.stdout. How should a callback-based Transform report a failure, how is that different from an async generator stage, and what changes if you use .pipe() instead of pipeline?',
      solution: {
        explanation:
          'The two stage styles report failure differently. In an async generator stage, throw (or a rejected await) rejects the iteration, and pipeline treats that as the stage failing. In a callback-based Transform you report failure by calling callback(error) (or this.destroy(error)); that is what the stream machinery turns into an "error" event. A bare throw inside transform() is not a reported stream error: it propagates as an ordinary exception through whatever code called write(), and unless something catches it, it becomes an uncaught exception. pipeline handles a stage\'s reported failure (an error event, a rejected generator, a destroy), not arbitrary uncaught throws. When a stage reports failure, pipeline rejects and destroys the streams that are still active (stdout is special and is not closed). With plain .pipe() the reported error is emitted as an "error" event on that stream only; the source is not destroyed and keeps its file descriptor open, the destination is never ended, and if no "error" listener is attached the process crashes with an unhandled error event. That is the practical reason to prefer pipeline.',
        example: {
          title: 'Generator stage versus callback(error)',
          language: 'typescript',
          code: `import { Readable, Transform, Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

// 1. Async generator stage: throwing here would reject the iteration and therefore the pipeline.
await pipeline(
  Readable.from(['hello ', 'world\\n']),
  async function* (chunks: AsyncIterable<string>) {
    for await (const chunk of chunks) yield chunk.toUpperCase();
  },
  process.stdout,
);

// 2. Callback-based Transform: report failure with callback(error), not with a bare throw.
const rejectBad = new Transform({
  transform(chunk: Buffer, _encoding, callback) {
    if (chunk.includes('!')) {
      callback(new Error('bad chunk'));
      return;
    }
    callback(null, chunk.toString().toUpperCase());
  },
});
const sink = new Writable({ write: (_chunk, _encoding, callback) => callback() });
try {
  await pipeline(Readable.from(['fine ', 'oops!']), rejectBad, sink);
} catch (error) {
  console.log('pipeline rejected:', (error as Error).message);
  console.log('transform destroyed:', rejectBad.destroyed);
}`,
          expectedOutput: `HELLO WORLD
pipeline rejected: bad chunk
transform destroyed: true`,
        },
      },
    },
    {
      id: 'day-05-ex4',
      prompt:
        'You receive an upload through an HTTP request stream and must reject files over 5 MB without buffering them, and the client must actually receive the 413 status. Describe the algorithm and the HTTP status code, and say what happens to the socket and to the partial file.',
      solution: {
        explanation:
          'Insert a Transform (or generator stage) between the request and the destination that counts bytes. When the running total exceeds the limit it calls callback(error), which makes pipeline reject and destroy the destination. The catch block deletes the partial output file and answers 413 Payload Too Large if the response has not started. The subtle part is the socket: a pipeline rooted at the req stream also destroys req, and destroying req destroys the socket, so the client typically sees a connection reset and never reads the 413. To deliver the status, feed pipeline from req.iterator({ destroyOnReturn: false }) instead of req itself, so a failure stops buffering and cleans up the file but leaves the connection open. Write the 413, then discard a bounded amount of the unread body (and destroy the socket if the client keeps sending). Deliberately resetting the connection is a legitimate defence against abusive clients, but then there is no 413 to promise. Check Content-Length first as an early fast rejection (no body is read at all) but do not rely on it, since chunked uploads have no length and a client can lie. The example below was checked at the client for a small upload, an oversize declared length and an oversize chunked upload with no length. Also set server timeouts so slow-loris style uploads cannot hold the connection forever.',
        example: {
          title: 'Upload with a size limit that still delivers the 413 (upload.ts)',
          language: 'typescript',
          code: `import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createWriteStream } from 'node:fs';
import { mkdtemp, readdir, rename, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const MAX_BYTES = 64 * 1024; // 5 * 1024 * 1024 in the exercise; small here so the demo is quick

class PayloadTooLargeError extends Error {}

function limitBytes(maxBytes: number): Transform {
  let seen = 0;
  return new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      seen += chunk.length;
      if (seen > maxBytes) {
        callback(new PayloadTooLargeError('Upload exceeds ' + maxBytes + ' bytes'));
        return;
      }
      callback(null, chunk);
    },
  });
}

function reply(res: ServerResponse, status: number, text: string): void {
  res.writeHead(status, { 'Content-Type': 'text/plain', 'Content-Length': Buffer.byteLength(text) });
  res.end(text);
}

// After the 413 is written, discard a bounded amount of the unread body, then give up on the socket.
function discardRest(req: IncomingMessage, cap = 256 * 1024): void {
  let seen = 0;
  req.on('data', (chunk: Buffer) => {
    seen += chunk.length;
    if (seen > cap) req.destroy();
  });
  req.resume();
}

const dir = await mkdtemp(path.join(tmpdir(), 'upload-'));

async function receiveUpload(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const declared = Number(req.headers['content-length'] ?? 0);
  if (declared > MAX_BYTES) {
    reply(res, 413, 'Upload exceeds ' + MAX_BYTES + ' bytes');
    discardRest(req);
    return;
  }
  const partial = path.join(dir, randomUUID() + '.part');
  try {
    // An iterator with destroyOnReturn: false keeps the request (and its socket) alive if the pipeline fails.
    await pipeline(req.iterator({ destroyOnReturn: false }), limitBytes(MAX_BYTES), createWriteStream(partial));
    await rename(partial, partial.replace(/\\.part$/, '.bin'));
    reply(res, 201, 'stored');
  } catch (error) {
    await rm(partial, { force: true, maxRetries: 3 }); // remove the partial output
    if (error instanceof PayloadTooLargeError) {
      reply(res, 413, error.message);
      discardRest(req);
    } else {
      reply(res, 500, 'upload failed');
    }
  }
}

const server = createServer((req, res) => {
  receiveUpload(req, res).catch(() => res.destroy());
});
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;

async function* chunks(count: number, size: number): AsyncGenerator<Buffer> {
  for (let i = 0; i < count; i++) yield Buffer.alloc(size, 120);
}
async function post(label: string, body: BodyInit | AsyncGenerator<Buffer>): Promise<void> {
  const response = await fetch(url, { method: 'POST', body: body as BodyInit, duplex: 'half' } as RequestInit);
  console.log(label + ' -> ' + response.status + ' ' + (await response.text()));
}

await post('small upload', 'x'.repeat(1000));
await post('declared length 300000', 'x'.repeat(300_000));
await post('chunked, no length', chunks(30, 10_000)); // 300000 bytes, no Content-Length
console.log('files left behind:', (await readdir(dir)).map((name) => path.extname(name)));

server.close();
server.closeAllConnections();
await rm(dir, { recursive: true, force: true });`,
          expectedOutput: `small upload -> 201 stored
declared length 300000 -> 413 Upload exceeds 65536 bytes
chunked, no length -> 413 Upload exceeds 65536 bytes
files left behind: [ '.bin' ]`,
        },
      },
    },
  ],
  commonMistakes: [
    {
      mistake:
        'Reading entire files or request bodies into memory (readFile, concatenating all chunks) for unbounded or user-controlled sizes.',
      correction:
        'Stream with pipeline, enforce explicit size limits, and reserve full buffering for small, bounded payloads such as JSON bodies under a few hundred kilobytes.',
    },
    {
      mistake:
        'Ignoring the return value of write() or never waiting for drain, causing unbounded memory growth when the consumer is slow.',
      correction:
        'Use pipeline or pipe, or await once(stream, "drain") whenever write() returns false. Test with a deliberately slow consumer.',
    },
    {
      mistake:
        'Chaining .pipe() calls without error handling, leaving file descriptors open and crashing on unhandled "error" events.',
      correction:
        'Use stream/promises pipeline, which destroys the still-active streams on failure and returns a Promise you can try/catch.',
    },
    {
      mistake:
        'Calling chunk.toString() on each chunk and assuming chunks align with characters or lines, corrupting multi-byte characters or splitting records.',
      correction:
        'Decode with setEncoding or StringDecoder, keep a remainder buffer in your Transform, and flush it at the end.',
    },
    {
      mistake:
        'Using Buffer.allocUnsafe and returning or logging the buffer without fully overwriting it, or treating string length as byte length for limits.',
      correction:
        'Use Buffer.alloc unless you overwrite every byte, and use Buffer.byteLength for sizes expressed in bytes.',
    },
  ],
  interviewQuestions: [
    {
      id: 'day-05-q1',
      topic: 'node-runtime',
      question: 'What is a Buffer in Node.js and how does it relate to typed arrays and strings?',
      answer:
        'A Buffer is a fixed-length sequence of raw bytes, implemented as a subclass of Uint8Array with extra helpers for encoding and decoding (toString, Buffer.from(string, encoding)), reading and writing integers and floats with endianness (readUInt32BE, writeInt16LE), concatenation, comparison and searching. Its memory is allocated outside the V8 heap. Strings are sequences of UTF-16 code units; converting to bytes requires choosing an encoding, usually UTF-8, so a string\'s length is not its byte length. Buffers are what sockets, files and network protocols actually carry. Buffer.alloc returns zero-filled memory while allocUnsafe may expose old memory and should be used only if every byte is overwritten. subarray returns a view sharing the same memory, not a copy.',
    },
    {
      id: 'day-05-q2',
      topic: 'node-runtime',
      question: 'What are the types of streams in Node.js, and why would you use streams instead of reading a whole file?',
      answer:
        'There are four types: Readable (source), Writable (destination), Duplex (independent read and write sides, such as a TCP socket) and Transform (a Duplex that transforms data, such as gzip or a parser). Streams process data in chunks, so memory stays bounded regardless of total size, the consumer can start work or the client can start receiving before all data is available (lower latency), and I/O overlaps with processing. Reading a 2 GB file with readFile would allocate 2 GB per request, which is slow and can crash the process under concurrency. Streams also compose through pipeline and carry backpressure signals, so a fast producer cannot overwhelm a slow consumer. Use buffering only when the payload is small and bounded or when you genuinely need random access to the whole content.',
    },
    {
      id: 'day-05-q3',
      topic: 'node-runtime',
      question: 'What is backpressure, and how does Node implement it?',
      answer:
        'Backpressure tells a fast producer to pause when the consumer falls behind. highWaterMark is a threshold measured in bytes or, in object mode, objects; it does not cap memory. On a healthy writable, write(chunk) can accept the chunk and return false because the threshold was reached. Stop writing until drain. pipe() and pipeline() handle that pause and resume for you. Ignoring the signal can grow the queue until the process runs out of memory.',
    },
    {
      id: 'day-05-q4',
      topic: 'node-runtime',
      question: 'Why is stream.pipeline preferred over readable.pipe(writable)?',
      answer:
        '.pipe() handles data flow and backpressure but not failure. If the source errors, the destination is not closed; if the destination errors, the source is unpiped but not destroyed and may leak a file descriptor; and unhandled "error" events on any stream can crash the process, so you must attach listeners to each stream manually. pipeline (callback form in node:stream, Promise form in node:stream/promises) wires everything together, destroys the still-active streams (not readables that already ended or writables that already finished) if any one fails or closes prematurely, surfaces the first error through the callback or a rejected Promise and supports async generator stages and an AbortSignal. It therefore gives correct cleanup with far less code and is the recommended way to compose streams.',
    },
    {
      id: 'day-05-q5',
      topic: 'system-design',
      question:
        'You are asked to export 5 million database rows as a CSV download without exhausting memory. How would you design it?',
      answer:
        'Stream end to end. Query the database with a cursor or keyset-paginated batches (or a driver streaming API) so rows are fetched in small chunks, expose them as a Readable in object mode (an async generator wrapped by Readable.from works well), transform each row into a CSV line (escaping quotes, commas and newlines properly) in a Transform or generator stage, and pipeline the result into the HTTP response with Content-Type: text/csv and Content-Disposition for the filename, optionally through createGzip when the client accepts it. Backpressure then slows database fetching to the speed of the client connection. Handle client disconnects by aborting the query (AbortSignal or cursor.close), set statement and request timeouts, avoid holding a pooled connection for hours (consider generating the file in a background job and delivering a download link for very large exports), and add monitoring on duration and memory.',
    },
  ],
} satisfies LessonContent;
