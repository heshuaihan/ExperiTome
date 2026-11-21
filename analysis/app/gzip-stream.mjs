// SPDX-License-Identifier: MIT
import {Inflate} from './vendor/pako/pako.esm.mjs';

const inputChunkSize = 16 * 1024;
const outputChunkSize = 64 * 1024;

/** Decode consecutive gzip members from a local Blob with backpressure and cancellation. */
export function gunzipStream(file) {
  let offset = 0;
  let codec;
  let pending = [];
  let cancelled = false;
  return new ReadableStream({
    async pull(controller) {
      while (!pending.length && offset < file.size) {
        const end = Math.min(offset + inputChunkSize, file.size);
        const input = new Uint8Array(await file.slice(offset, end).arrayBuffer());
        if (cancelled) return;
        if (input.length !== end - offset) throw Error('gzip 文件在读取时发生变化。');
        offset = end;
        // pako consumes consecutive members in a single chunk. Restart at a member ending on a chunk boundary.
        if (!codec || codec.ended) {
          codec = new Inflate({windowBits:31, chunkSize:outputChunkSize});
          codec.onData = bytes => pending.push(bytes);
        }
        if (!codec.push(input, offset === file.size) || codec.err) {
          throw Error('gzip 无法解码，文件可能不完整或格式不正确。');
        }
      }
      if (pending.length) controller.enqueue(pending.shift());
      else if (codec?.ended) controller.close();
      else throw Error('gzip 文件不完整。');
    },
    cancel() {
      cancelled = true;
      pending = [];
    },
  }, {highWaterMark:0});
}
