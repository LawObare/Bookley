export interface DictionaryDefinition {
  definition: string;
  example?: string;
}

export interface DictionaryMeaning {
  partOfSpeech: string;
  definitions: DictionaryDefinition[];
  synonyms: string[];
}

export interface DictionaryEntry {
  word: string;
  phonetic?: string;
  audioUrl?: string;
  meanings: DictionaryMeaning[];
  source: 'dictionary' | 'wiktionary';
}

export interface WikiSearchHit {
  title: string;
  pageid: number;
  snippet: string;
}

export interface WikiSummary {
  title: string;
  description?: string;
  extract: string;
  thumbnailUrl?: string;
  url?: string;
}

export type LookupStatus = 'ok' | 'empty' | 'offline' | 'error';

export interface WebLookupResult {
  query: string;
  status: LookupStatus;
  dictionary: DictionaryEntry | null;
  wikiSummary: WikiSummary | null;
  wikiHits: WikiSearchHit[];
  errorMessage?: string;
}

const MAX_CACHE_ENTRIES = 50;
const lookupCache = new Map<string, WebLookupResult>();
const wikiSummaryCache = new Map<string, WikiSummary>();

function setBoundedCache<T>(cache: Map<string, T>, key: string, value: T): void {
  if (cache.has(key)) cache.delete(key);
  cache.set(key, value);
  if (cache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
}

export function clearWebLookupCache(): void {
  lookupCache.clear();
  wikiSummaryCache.clear();
}

/** Collapses whitespace, strips outer quotes/brackets/trailing punctuation, and caps length. */
export function cleanLookupQuery(raw: string): string {
  const collapsed = raw.replace(/\s+/g, ' ').trim();
  const stripped = collapsed
    .replace(/^[\s"'“”‘’()[\]{}]+/, '')
    .replace(/[\s"'“”‘’()[\]{}.,;:!?]+$/, '')
    .trim();
  if (!stripped) return '';
  return stripped.length > 160 ? stripped.slice(0, 160).trim() : stripped;
}

/**
 * Returns a lowercase lookup term when the query is 1–2 simple words (letters, hyphens, apostrophes).
 * Longer phrases and sentences return `null` so they go straight to Wikipedia search.
 */
export function extractDictionaryWord(query: string): string | null {
  const cleaned = cleanLookupQuery(query);
  if (!cleaned || cleaned.length > 40) return null;
  const parts = cleaned.split(' ').filter(Boolean);
  if (parts.length < 1 || parts.length > 2) return null;
  const isWord = (token: string) => /^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ'’-]*$/.test(token);
  if (!parts.every(isWord)) return null;
  return parts.join(' ').replace(/’/g, "'").toLowerCase();
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  hellip: '…',
};

/** Strips HTML tags and decodes common named and numeric entities safely as plain text. */
export function stripHtmlTags(html: string): string {
  if (!html) return '';
  const withoutTags = html.replace(/<[^>]*>/g, ' ');
  const decoded = withoutTags
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&([a-zA-Z]+);/g, (match, name: string) => NAMED_ENTITIES[name.toLowerCase()] ?? match);
  return decoded
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,;:!?])/g, '$1')
    .trim();
}

/** Parses `api.dictionaryapi.dev/api/v2/entries/en/<word>` JSON response. */
export function parseDictionaryApiResponse(json: unknown): DictionaryEntry | null {
  if (!Array.isArray(json) || json.length === 0) return null;
  const first = json[0] as Record<string, unknown>;
  const word = typeof first.word === 'string' ? first.word.trim() : '';
  if (!word) return null;

  let phonetic = typeof first.phonetic === 'string' ? first.phonetic.trim() : '';
  let audioUrl = '';

  const phonetics = Array.isArray(first.phonetics) ? first.phonetics : [];
  for (const item of phonetics) {
    if (!item || typeof item !== 'object') continue;
    const p = item as Record<string, unknown>;
    if (!phonetic && typeof p.text === 'string' && p.text.trim()) {
      phonetic = p.text.trim();
    }
    if (!audioUrl && typeof p.audio === 'string' && p.audio.trim().startsWith('https://')) {
      audioUrl = p.audio.trim();
    }
  }

  const meanings: DictionaryMeaning[] = [];
  const rawMeanings = Array.isArray(first.meanings) ? first.meanings : [];
  for (const item of rawMeanings) {
    if (!item || typeof item !== 'object') continue;
    if (meanings.length >= 4) break;
    const m = item as Record<string, unknown>;
    const partOfSpeech = typeof m.partOfSpeech === 'string' ? m.partOfSpeech.trim() : '';
    if (!partOfSpeech) continue;

    const definitions: DictionaryDefinition[] = [];
    const synSet = new Set<string>();
    if (Array.isArray(m.synonyms)) {
      for (const s of m.synonyms) {
        if (typeof s === 'string' && s.trim() && synSet.size < 6) {
          synSet.add(s.trim());
        }
      }
    }

    const rawDefs = Array.isArray(m.definitions) ? m.definitions : [];
    for (const rawDef of rawDefs) {
      if (!rawDef || typeof rawDef !== 'object') continue;
      const d = rawDef as Record<string, unknown>;
      const text = typeof d.definition === 'string' ? d.definition.trim() : '';
      if (!text) continue;
      if (definitions.length < 3) {
        const example =
          typeof d.example === 'string' && d.example.trim() ? d.example.trim() : undefined;
        definitions.push({ definition: text, example });
      }
      if (Array.isArray(d.synonyms)) {
        for (const s of d.synonyms) {
          if (typeof s === 'string' && s.trim() && synSet.size < 6) {
            synSet.add(s.trim());
          }
        }
      }
    }

    if (definitions.length > 0) {
      meanings.push({
        partOfSpeech,
        definitions,
        synonyms: Array.from(synSet),
      });
    }
  }

  if (meanings.length === 0) return null;
  return {
    word,
    phonetic: phonetic || undefined,
    audioUrl: audioUrl || undefined,
    meanings,
    source: 'dictionary',
  };
}

/** Parses `en.wiktionary.org/api/rest_v1/page/definition/<word>` JSON response. */
export function parseWiktionaryResponse(word: string, json: unknown): DictionaryEntry | null {
  if (!json || typeof json !== 'object') return null;
  const enList = (json as Record<string, unknown>).en;
  if (!Array.isArray(enList) || enList.length === 0) return null;

  const meanings: DictionaryMeaning[] = [];
  for (const item of enList) {
    if (!item || typeof item !== 'object') continue;
    if (meanings.length >= 4) break;
    const entry = item as Record<string, unknown>;
    const partOfSpeech =
      typeof entry.partOfSpeech === 'string' ? entry.partOfSpeech.trim().toLowerCase() : '';
    if (!partOfSpeech) continue;

    const definitions: DictionaryDefinition[] = [];
    const rawDefs = Array.isArray(entry.definitions) ? entry.definitions : [];
    for (const rawDef of rawDefs) {
      if (!rawDef || typeof rawDef !== 'object') continue;
      if (definitions.length >= 3) break;
      const d = rawDef as Record<string, unknown>;
      const rawText = typeof d.definition === 'string' ? d.definition : '';
      const cleaned = stripHtmlTags(rawText);
      if (!cleaned) continue;

      let example: string | undefined;
      if (Array.isArray(d.parsedExamples) && d.parsedExamples.length > 0) {
        const firstEx = d.parsedExamples[0] as Record<string, unknown>;
        if (typeof firstEx?.example === 'string') {
          const exText = stripHtmlTags(firstEx.example);
          if (exText) example = exText;
        }
      } else if (Array.isArray(d.examples) && typeof d.examples[0] === 'string') {
        const exText = stripHtmlTags(d.examples[0]);
        if (exText) example = exText;
      }

      definitions.push({ definition: cleaned, example });
    }

    if (definitions.length > 0) {
      meanings.push({ partOfSpeech, definitions, synonyms: [] });
    }
  }

  if (meanings.length === 0) return null;
  return {
    word: cleanLookupQuery(word) || word,
    meanings,
    source: 'wiktionary',
  };
}

/** Parses `en.wikipedia.org/w/api.php?action=query&list=search` JSON response. */
export function parseWikipediaSearchResponse(json: unknown): WikiSearchHit[] {
  if (!json || typeof json !== 'object') return [];
  const queryObj = (json as Record<string, unknown>).query;
  if (!queryObj || typeof queryObj !== 'object') return [];
  const search = (queryObj as Record<string, unknown>).search;
  if (!Array.isArray(search)) return [];

  const hits: WikiSearchHit[] = [];
  for (const item of search) {
    if (!item || typeof item !== 'object') continue;
    if (hits.length >= 5) break;
    const h = item as Record<string, unknown>;
    const title = typeof h.title === 'string' ? h.title.trim() : '';
    const pageid = typeof h.pageid === 'number' ? h.pageid : -1;
    const snippet = typeof h.snippet === 'string' ? stripHtmlTags(h.snippet) : '';
    if (!title || pageid < 0) continue;
    hits.push({ title, pageid, snippet });
  }
  return hits;
}

/** Parses `en.wikipedia.org/api/rest_v1/page/summary/<title>` JSON response. */
export function parseWikipediaSummaryResponse(json: unknown): WikiSummary | null {
  if (!json || typeof json !== 'object') return null;
  const obj = json as Record<string, unknown>;
  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  const extract = typeof obj.extract === 'string' ? obj.extract.trim() : '';
  if (!title || !extract) return null;

  const description =
    typeof obj.description === 'string' && obj.description.trim()
      ? obj.description.trim()
      : undefined;

  const thumb = obj.thumbnail as Record<string, unknown> | undefined;
  const thumbnailUrl =
    typeof thumb?.source === 'string' && thumb.source.startsWith('https://')
      ? thumb.source
      : undefined;

  const contentUrls = obj.content_urls as Record<string, Record<string, unknown>> | undefined;
  const url =
    typeof contentUrls?.desktop?.page === 'string' &&
    contentUrls.desktop.page.startsWith('https://')
      ? contentUrls.desktop.page
      : undefined;

  return { title, description, extract, thumbnailUrl, url };
}

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}

function isOfflineNow(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

/** Fetches and parses a Wikipedia article summary (cached in memory). */
export async function fetchWikipediaSummary(
  title: string,
  signal?: AbortSignal,
): Promise<WikiSummary | null> {
  const key = title.trim().toLowerCase();
  if (!key) return null;
  const cached = wikiSummaryCache.get(key);
  if (cached) return cached;

  const slug = encodeURIComponent(title.trim().replace(/ /g, '_'));
  const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`, {
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) return null;
  const data: unknown = await res.json();
  const parsed = parseWikipediaSummaryResponse(data);
  if (parsed) {
    setBoundedCache(wikiSummaryCache, key, parsed);
  }
  return parsed;
}

async function fetchDictionaryEntry(
  term: string,
  signal?: AbortSignal,
): Promise<DictionaryEntry | null> {
  const encoded = encodeURIComponent(term);
  try {
    const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encoded}`, {
      headers: { Accept: 'application/json' },
      signal,
    });
    if (res.ok) {
      const parsed = parseDictionaryApiResponse(await res.json());
      if (parsed) return parsed;
    }
  } catch (err) {
    if (isAbortError(err)) throw err;
  }

  try {
    const res = await fetch(`https://en.wiktionary.org/api/rest_v1/page/definition/${encoded}`, {
      headers: { Accept: 'application/json' },
      signal,
    });
    if (res.ok) {
      return parseWiktionaryResponse(term, await res.json());
    }
  } catch (err) {
    if (isAbortError(err)) throw err;
  }

  return null;
}

async function fetchWikipediaHits(
  query: string,
  signal?: AbortSignal,
): Promise<{ hits: WikiSearchHit[]; failed: boolean }> {
  try {
    const url = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=5&origin=*&format=json`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!res.ok) return { hits: [], failed: true };
    const parsed = parseWikipediaSearchResponse(await res.json());
    return { hits: parsed, failed: false };
  } catch (err) {
    if (isAbortError(err)) throw err;
    return { hits: [], failed: true };
  }
}

/**
 * Performs a zero-key in-app lookup across Free Dictionary, Wiktionary, and Wikipedia.
 * Returns structured results ready to render directly in Bookley without opening a browser tab.
 */
export async function performWebLookup(
  rawQuery: string,
  signal?: AbortSignal,
): Promise<WebLookupResult> {
  const query = cleanLookupQuery(rawQuery);
  if (!query) {
    return {
      query: '',
      status: 'empty',
      dictionary: null,
      wikiSummary: null,
      wikiHits: [],
    };
  }

  const cacheKey = query.toLowerCase();
  const cached = lookupCache.get(cacheKey);
  if (cached) return cached;

  if (isOfflineNow()) {
    return {
      query,
      status: 'offline',
      dictionary: null,
      wikiSummary: null,
      wikiHits: [],
    };
  }

  const dictTerm = extractDictionaryWord(query);
  let dictionary: DictionaryEntry | null = null;
  let wikiHits: WikiSearchHit[] = [];
  let wikiFailed = false;

  const [dictResult, wikiResult] = await Promise.all([
    dictTerm ? fetchDictionaryEntry(dictTerm, signal) : Promise.resolve(null),
    fetchWikipediaHits(query, signal),
  ]);

  dictionary = dictResult;
  wikiHits = wikiResult.hits;
  wikiFailed = wikiResult.failed;

  let wikiSummary: WikiSummary | null = null;
  if (wikiHits.length > 0) {
    try {
      wikiSummary = await fetchWikipediaSummary(wikiHits[0].title, signal);
    } catch (err) {
      if (isAbortError(err)) throw err;
      wikiSummary = null;
    }
  }

  if (!dictionary && wikiHits.length === 0 && !wikiSummary) {
    if (wikiFailed) {
      return {
        query,
        status: isOfflineNow() ? 'offline' : 'error',
        dictionary: null,
        wikiSummary: null,
        wikiHits: [],
        errorMessage: 'Could not reach lookup services right now.',
      };
    }
    return {
      query,
      status: 'empty',
      dictionary: null,
      wikiSummary: null,
      wikiHits: [],
    };
  }

  const result: WebLookupResult = {
    query,
    status: 'ok',
    dictionary,
    wikiSummary,
    wikiHits,
  };
  setBoundedCache(lookupCache, cacheKey, result);
  return result;
}
