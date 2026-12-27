import { describe, expect, it } from 'vitest';
import {
  arrayBufferToBase64,
  base64ToArrayBuffer,
  splitBufferIntoChunks,
} from '../storage';

describe('binary storage base64 helpers', () => {
  it('round-trips empty buffers', () => {
    const empty = new ArrayBuffer(0);
    const encoded = arrayBufferToBase64(empty);
    expect(encoded).toBe('');
    expect(base64ToArrayBuffer(encoded).byteLength).toBe(0);
  });

  it('round-trips ASCII PDF headers', () => {
    const header = new TextEncoder().encode('%PDF-1.7\n');
    const encoded = arrayBufferToBase64(header.buffer);
    const decoded = new Uint8Array(base64ToArrayBuffer(encoded));
    expect(Array.from(decoded)).toEqual(Array.from(header));
  });

  it('round-trips the full 0x00..0xFF byte range', () => {
    const bytes = new Uint8Array(256);
    for (let i = 0; i < 256; i += 1) bytes[i] = i;
    const decoded = new Uint8Array(base64ToArrayBuffer(arrayBufferToBase64(bytes.buffer)));
    expect(Array.from(decoded)).toEqual(Array.from(bytes));
  });

  it('round-trips multi-chunk 100KB binary payloads safely', () => {
    const size = 100 * 1024;
    const bytes = new Uint8Array(size);
    for (let i = 0; i < size; i += 1) bytes[i] = (i * 31) % 256;
    const decoded = new Uint8Array(base64ToArrayBuffer(arrayBufferToBase64(bytes.buffer)));
    expect(decoded.byteLength).toBe(size);
    expect(decoded[0]).toBe(bytes[0]);
    expect(decoded[size - 1]).toBe(bytes[size - 1]);
    expect(decoded[65536]).toBe(bytes[65536]);
  });
});

describe('splitBufferIntoChunks', () => {
  it('returns a single empty chunk for empty buffers', () => {
    const empty = new ArrayBuffer(0);
    const chunks = splitBufferIntoChunks(empty, 16);
    expect(chunks).toHaveLength(1);
    expect(chunks[0].byteLength).toBe(0);
  });

  it('keeps small buffers intact in one chunk', () => {
    const data = new Uint8Array([1, 2, 3, 4, 5]);
    const chunks = splitBufferIntoChunks(data.buffer, 16);
    expect(chunks).toHaveLength(1);
    expect(Array.from(new Uint8Array(chunks[0]))).toEqual([1, 2, 3, 4, 5]);
  });

  it('splits exact multiples evenly', () => {
    const data = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    const chunks = splitBufferIntoChunks(data.buffer, 3);
    expect(chunks.map((c) => Array.from(new Uint8Array(c)))).toEqual([
      [0, 1, 2],
      [3, 4, 5],
      [6, 7, 8],
    ]);
  });

  it('preserves remainder bytes and reassembles byte-for-byte', () => {
    const data = new Uint8Array(25);
    for (let i = 0; i < data.length; i += 1) data[i] = (i * 7 + 3) % 256;
    const chunks = splitBufferIntoChunks(data.buffer, 6);
    expect(chunks.map((c) => c.byteLength)).toEqual([6, 6, 6, 6, 1]);
    const merged = new Uint8Array(chunks.reduce((sum, c) => sum + c.byteLength, 0));
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(new Uint8Array(chunk), offset);
      offset += chunk.byteLength;
    }
    expect(Array.from(merged)).toEqual(Array.from(data));
  });
});
