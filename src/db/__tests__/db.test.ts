import { describe, expect, it } from 'vitest';
import { cleanPdfTitle, HARDCOVER_PALETTE, pickHardcoverColor } from '../importPdf';
import { buildBookNotesExport, mergeAnnotations } from '../backup';
import type { AnnotationRecord, BookRecord, BookmarkRecord } from '../schema';

describe('cleanPdfTitle', () => {
  it('keeps valid metadata titles', () => {
    expect(cleanPdfTitle('The Elements of Typographic Style', 'foo_bar.pdf')).toBe(
      'The Elements of Typographic Style',
    );
  });

  it('rejects junk Microsoft Word metadata and prettifies filename', () => {
    expect(cleanPdfTitle('Microsoft Word - final.docx', '9780134685991_effective_java-3rd_ed.pdf')).toBe(
      'Effective Java 3rd Ed',
    );
  });

  it('rejects Untitled metadata and handles minor words', () => {
    expect(cleanPdfTitle('Untitled', 'a_pattern_language_of_architecture.pdf')).toBe(
      'A Pattern Language of Architecture',
    );
  });
});

describe('pickHardcoverColor', () => {
  it('deterministically returns a valid clothbound hardcover color from the palette', () => {
    const a1 = pickHardcoverColor('sha256:book-one');
    const a2 = pickHardcoverColor('sha256:book-one');
    expect(a1).toBe(a2);
    expect(HARDCOVER_PALETTE).toContain(a1);
    expect(a1).toMatch(/^#[0-9A-F]{6}$/i);
  });
});

describe('mergeAnnotations', () => {
  const base: AnnotationRecord = {
    id: 'an-1',
    bookId: 'b-1',
    pageNumber: 12,
    kind: 'note',
    color: '#263B5E',
    payload: { kind: 'note', x: 0.2, y: 0.3, size: 'S', tiltDeg: -0.5, text: 'Old' },
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  it('preserves local-only additions and picks newer updatedAt on conflict', () => {
    const localOnly: AnnotationRecord = {
      ...base,
      id: 'an-local',
      payload: { kind: 'note', x: 0.1, y: 0.1, size: 'M', tiltDeg: 0.4, text: 'Local' },
    };
    const newerIncoming: AnnotationRecord = {
      ...base,
      payload: { kind: 'note', x: 0.2, y: 0.3, size: 'S', tiltDeg: -0.5, text: 'Updated' },
      updatedAt: '2026-02-01T00:00:00.000Z',
    };
    const brandNewIncoming: AnnotationRecord = {
      ...base,
      id: 'an-new',
      payload: { kind: 'note', x: 0.5, y: 0.5, size: 'L', tiltDeg: 0.2, text: 'Imported' },
    };

    const merged = mergeAnnotations([base, localOnly], [newerIncoming, brandNewIncoming]);
    expect(merged).toHaveLength(3);
    expect(merged.find((a) => a.id === 'an-1')?.payload).toMatchObject({ text: 'Updated' });
    expect(merged.find((a) => a.id === 'an-local')).toBeDefined();
    expect(merged.find((a) => a.id === 'an-new')).toBeDefined();
  });

  it('ignores stale incoming updates', () => {
    const newerLocal: AnnotationRecord = {
      ...base,
      payload: { kind: 'note', x: 0.2, y: 0.3, size: 'S', tiltDeg: -0.5, text: 'Newer local' },
      updatedAt: '2026-03-01T00:00:00.000Z',
    };
    const merged = mergeAnnotations([newerLocal], [base]);
    expect(merged[0].payload).toMatchObject({ text: 'Newer local' });
  });
});

describe('buildBookNotesExport', () => {
  it('produces a schemaVersion 1 portable export with normalized coordinates', () => {
    const book: BookRecord = {
      id: 'b-1',
      fingerprint: 'sha256:abc123',
      title: 'Invisible Cities',
      author: 'Italo Calvino',
      pageCount: 165,
      coverColor: '#231D30',
      currentPage: 42,
      shelf: 'reading',
      storageKind: 'opfs',
      fileSize: 1024,
      addedAt: '2026-01-01T00:00:00.000Z',
      lastReadAt: '2026-01-02T00:00:00.000Z',
    };
    const bookmarks: BookmarkRecord[] = [
      { id: 'bm-1', bookId: 'b-1', pageNumber: 42, label: 'Thin Cities', createdAt: '2026-01-02T00:00:00.000Z' },
    ];
    const annotations: AnnotationRecord[] = [
      {
        id: 'an-1',
        bookId: 'b-1',
        pageNumber: 42,
        kind: 'note',
        color: '#263B5E',
        payload: { kind: 'note', x: 0.14, y: 0.31, size: 'S', tiltDeg: -0.7, text: 'Memory and desire' },
        createdAt: '2026-01-02T00:00:00.000Z',
        updatedAt: '2026-01-02T00:00:00.000Z',
      },
    ];

    const exported = buildBookNotesExport(book, bookmarks, annotations);
    expect(exported.schemaVersion).toBe(1);
    expect(exported.book.fingerprint).toBe('sha256:abc123');
    expect(exported.bookmarks[0]).not.toHaveProperty('bookId');
    expect(exported.annotations[0]).not.toHaveProperty('bookId');
  });
});
