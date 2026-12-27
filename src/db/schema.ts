import Dexie, { type EntityTable } from 'dexie';

export type BookShelf = 'unread' | 'reading' | 'finished';
export type StorageKind = 'opfs' | 'idb' | 'tauri' | 'capacitor';
export type AnnotationKind = 'note' | 'highlight' | 'strike' | 'underline' | 'circle' | 'ink';
export type ThemeMode = 'light' | 'dark';
export type DarkPaperMode = 'smart' | 'sepia' | 'original';
export type PageLayoutMode = 'spread' | 'single';
export type PageTurnMode = 'fold' | 'curl';

export type ShelfWoodFinish = 'mahogany' | 'oak' | 'walnut' | 'chalk' | 'charcoal';
export type ShelfLabelStyle = 'clean' | 'plaque';
export type ShelfDecorId =
  | 'snake-plant'
  | 'pothos'
  | 'fern'
  | 'cactus'
  | 'bonsai'
  | 'sprout-pot'
  | 'bamboo'
  | 'amphora'
  | 'mug'
  | 'teapot'
  | 'lamp'
  | 'desk-lamp'
  | 'globe'
  | 'hourglass'
  | 'candle'
  | 'inkwell'
  | 'clock'
  | 'mantel-clock'
  | 'microscope'
  | 'glasses'
  | 'radio'
  | 'camera'
  | 'telescope'
  | 'crystal'
  | 'lantern'
  | 'trophy'
  | 'framed-art'
  | 'teddy'
  | 'moai'
  | 'nesting-doll'
  | 'sailboat'
  | 'compass'
  | 'sunflower'
  | 'bouquet'
  | 'mushroom'
  | 'coral'
  | 'abacus'
  | 'scroll'
  | 'alembic'
  | 'scales'
  | 'headphones'
  | 'violin'
  | 'chess'
  | 'robot'
  | 'rocket'
  | 'owl'
  | 'duck'
  | 'crown'
  | 'dice'
  | 'projector'
  | 'shell'
  | 'oil-lamp';

export interface ShelfDecorPlacement {
  id: ShelfDecorId;
  /** Book index before which this prop sits (0 = far left, k = before book k, 999 = free/open shelf). */
  slot: number;
  /** Optional normalized horizontal position along the shelf floor (0.06..0.94). */
  x?: number;
  /** Optional 0-based tier index for multi-tier shelves; defaults to the last tier when omitted. */
  tier?: number;
}

export interface ShelfCategoryRecord {
  id: string;
  name: string;
  order: number;
  decor: ShelfDecorId[];
  decorPlacements?: ShelfDecorPlacement[];
  createdAt: string;
}

export interface NormalizedRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface NormalizedPoint {
  x: number;
  y: number;
  pressure?: number;
}

export type NoteSize = '2XS' | 'XS' | 'S' | 'M' | 'L' | 'XL';
export type NoteFontId = 'brush' | 'ballpoint' | 'neat' | 'margin' | 'cursive' | 'scrawl';

export interface NotePayload {
  kind: 'note';
  x: number;
  y: number;
  /** Optional normalized box width (0..1 of page width) for publisher-style wrapping. */
  width?: number;
  /** Optional normalized rect of the underlined word this note points back to. */
  anchorRect?: NormalizedRect;
  size: NoteSize;
  font?: NoteFontId;
  tiltDeg: number;
  text: string;
}

export interface TextMarkupPayload {
  kind: 'highlight' | 'strike' | 'underline' | 'circle';
  rects: NormalizedRect[];
  text: string;
}

export interface InkPayload {
  kind: 'ink';
  points: NormalizedPoint[];
  strokeWidth: number;
}

export type AnnotationPayload = NotePayload | TextMarkupPayload | InkPayload;

export interface BookRecord {
  id: string;
  fingerprint: string;
  title: string;
  author: string;
  pageCount: number;
  coverBlob?: Blob;
  coverColor: string;
  currentPage: number;
  shelf: BookShelf;
  categoryId?: string | null;
  shelfOrder?: number;
  storageKind: StorageKind;
  fileSize: number;
  addedAt: string;
  lastReadAt: string | null;
}

export interface BookFileRecord {
  bookId: string;
  data: ArrayBuffer;
}

export interface AnnotationRecord {
  id: string;
  bookId: string;
  pageNumber: number;
  kind: AnnotationKind;
  color: string;
  payload: AnnotationPayload;
  createdAt: string;
  updatedAt: string;
}

export interface BookmarkRecord {
  id: string;
  bookId: string;
  pageNumber: number;
  label: string;
  createdAt: string;
}

export interface PreferencesRecord {
  id: 'default';
  theme: ThemeMode;
  darkPaperMode: DarkPaperMode;
  pageLayout: PageLayoutMode;
  pageTurnMode: PageTurnMode;
  pageTurnSound: boolean;
  defaultInkColor: string;
  defaultHighlightColor: string;
}

export interface BookleyNotesExport {
  schemaVersion: 1;
  exportedAt: string;
  book: {
    fingerprint: string;
    title: string;
    author: string;
    pageCount: number;
    currentPage: number;
  };
  bookmarks: Array<Omit<BookmarkRecord, 'bookId'>>;
  annotations: Array<Omit<AnnotationRecord, 'bookId'>>;
}

export interface BookleyFullBackup {
  schemaVersion: 1;
  exportedAt: string;
  preferences?: PreferencesRecord;
  categories?: ShelfCategoryRecord[];
  books: Array<Omit<BookRecord, 'coverBlob'>>;
  bookmarks: BookmarkRecord[];
  annotations: AnnotationRecord[];
}

export class BookleyDB extends Dexie {
  books!: EntityTable<BookRecord, 'id'>;
  bookFiles!: EntityTable<BookFileRecord, 'bookId'>;
  annotations!: EntityTable<AnnotationRecord, 'id'>;
  bookmarks!: EntityTable<BookmarkRecord, 'id'>;
  preferences!: EntityTable<PreferencesRecord, 'id'>;
  categories!: EntityTable<ShelfCategoryRecord, 'id'>;

  constructor(name = 'bookley_v1') {
    super(name);
    this.version(1).stores({
      books: 'id, &fingerprint, shelf, lastReadAt, addedAt',
      bookFiles: 'bookId',
      annotations: 'id, bookId, [bookId+pageNumber], updatedAt',
      bookmarks: 'id, bookId, [bookId+pageNumber]',
      preferences: 'id',
    });
    this.version(2).stores({
      books: 'id, &fingerprint, shelf, categoryId, lastReadAt, addedAt',
      bookFiles: 'bookId',
      annotations: 'id, bookId, [bookId+pageNumber], updatedAt',
      bookmarks: 'id, bookId, [bookId+pageNumber]',
      preferences: 'id',
      categories: 'id, order',
    });
  }
}

export const db = new BookleyDB();
