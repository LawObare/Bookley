import { describe, expect, it } from 'vitest';
import { arrayBufferToBase64, base64ToArrayBuffer } from '../storage';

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
