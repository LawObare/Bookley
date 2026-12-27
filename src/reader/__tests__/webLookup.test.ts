import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cleanLookupQuery,
  clearWebLookupCache,
  extractDictionaryWord,
  parseDictionaryApiResponse,
  parseWikipediaSearchResponse,
  parseWikipediaSummaryResponse,
  parseWiktionaryResponse,
  performWebLookup,
  rankDictionaryForContext,
  stripHtmlTags,
  type DictionaryEntry,
} from '../webLookup';

describe('webLookup', () => {
  beforeEach(() => {
    clearWebLookupCache();
    vi.restoreAllMocks();
    Object.defineProperty(globalThis.navigator, 'onLine', {
      value: true,
      configurable: true,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('cleans queries and detects single-word dictionary candidates', () => {
    expect(cleanLookupQuery('  “revel,”  ')).toBe('revel');
    expect(cleanLookupQuery('World   Wide\nWeb.')).toBe('World Wide Web');
    expect(cleanLookupQuery('   ')).toBe('');

    expect(extractDictionaryWord('Revel!')).toBe('revel');
    expect(extractDictionaryWord('well-known')).toBe('well-known');
    expect(extractDictionaryWord('Web page')).toBe('web page');
    expect(extractDictionaryWord('JavaScript role in the World Wide Web')).toBeNull();
    expect(extractDictionaryWord('12345')).toBeNull();
  });

  it('strips HTML tags and decodes common entities safely', () => {
    expect(
      stripHtmlTags(
        'An instance of <a href="/wiki/merrymaking">merrymaking</a>; &ldquo;joy&rdquo; &amp; mirth &#39;now&#39;.',
      ),
    ).toBe("An instance of merrymaking; “joy” & mirth 'now'.");
    expect(
      stripHtmlTags('The <span class="searchmatch">World</span> Wide Web&#x2014;global system'),
    ).toBe('The World Wide Web—global system');
  });

  it('parses Free Dictionary, Wiktionary, Wikipedia search, and summary payloads', () => {
    const dict = parseDictionaryApiResponse([
      {
        word: 'revel',
        phonetic: '/ˈɹɛv.əl/',
        phonetics: [{ text: '/ˈɹɛv.əl/', audio: 'https://cdn.example.com/revel.mp3' }],
        meanings: [
          {
            partOfSpeech: 'verb',
            definitions: [
              { definition: 'To take delight in something.', example: 'They revel in music.' },
            ],
            synonyms: ['delight', 'celebrate'],
          },
        ],
      },
    ]);
    expect(dict?.source).toBe('dictionary');
    expect(dict?.phonetic).toBe('/ˈɹɛv.əl/');
    expect(dict?.audioUrl).toBe('https://cdn.example.com/revel.mp3');
    expect(dict?.meanings[0].definitions[0].definition).toBe('To take delight in something.');
    expect(dict?.meanings[0].synonyms).toEqual(['delight', 'celebrate']);

    const wikt = parseWiktionaryResponse('revel', {
      en: [
        {
          partOfSpeech: 'Verb',
          definitions: [
            {
              definition: 'To <a href="/wiki/make_merry">make merry</a>.',
              parsedExamples: [{ example: 'We <i>revel</i> tonight.' }],
            },
          ],
        },
      ],
    });
    expect(wikt?.source).toBe('wiktionary');
    expect(wikt?.meanings[0].partOfSpeech).toBe('verb');
    expect(wikt?.meanings[0].definitions[0].definition).toBe('To make merry.');
    expect(wikt?.meanings[0].definitions[0].example).toBe('We revel tonight.');

    const hits = parseWikipediaSearchResponse({
      query: {
        search: [
          {
            title: 'World Wide Web',
            pageid: 33139,
            snippet: 'The <span class="searchmatch">World Wide Web</span> is a system.',
          },
        ],
      },
    });
    expect(hits).toEqual([
      { title: 'World Wide Web', pageid: 33139, snippet: 'The World Wide Web is a system.' },
    ]);

    const summary = parseWikipediaSummaryResponse({
      title: 'World Wide Web',
      description: 'Linked hypertext system',
      extract: 'The World Wide Web is a global information system.',
      thumbnail: { source: 'https://upload.wikimedia.org/www.png' },
      content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/World_Wide_Web' } },
    });
    expect(summary?.title).toBe('World Wide Web');
    expect(summary?.description).toBe('Linked hypertext system');
    expect(summary?.url).toBe('https://en.wikipedia.org/wiki/World_Wide_Web');
  });

  it('fetches dictionary + Wikipedia for words and falls back to Wiktionary on 404', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('dictionaryapi.dev')) {
        return new Response(null, { status: 404 });
      }
      if (url.includes('wiktionary.org')) {
        return new Response(
          JSON.stringify({
            en: [{ partOfSpeech: 'Verb', definitions: [{ definition: 'To take pleasure.' }] }],
          }),
          { status: 200 },
        );
      }
      if (url.includes('w/api.php')) {
        return new Response(
          JSON.stringify({
            query: { search: [{ title: 'Revel', pageid: 101, snippet: 'A celebration.' }] },
          }),
          { status: 200 },
        );
      }
      if (url.includes('page/summary/Revel')) {
        return new Response(
          JSON.stringify({ title: 'Revel', extract: 'Revel may refer to celebration.' }),
          { status: 200 },
        );
      }
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await performWebLookup('revel');
    expect(res.status).toBe('ok');
    expect(res.dictionary?.source).toBe('wiktionary');
    expect(res.dictionary?.meanings[0].definitions[0].definition).toBe('To take pleasure.');
    expect(res.wikiSummary?.title).toBe('Revel');
    expect(res.wikiHits).toHaveLength(1);
  });

  it('skips dictionary endpoints for full sentences and returns offline when disconnected', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('w/api.php')) {
        return new Response(
          JSON.stringify({
            query: {
              search: [
                { title: 'World Wide Web', pageid: 33139, snippet: 'Global hypertext system.' },
              ],
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes('page/summary/World_Wide_Web')) {
        return new Response(
          JSON.stringify({ title: 'World Wide Web', extract: 'Global information system.' }),
          { status: 200 },
        );
      }
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await performWebLookup('JavaScript role in the World Wide Web');
    expect(res.status).toBe('ok');
    expect(res.dictionary).toBeNull();
    expect(res.wikiSummary?.title).toBe('World Wide Web');
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes('dictionaryapi'))).toBe(false);

    Object.defineProperty(globalThis.navigator, 'onLine', {
      value: false,
      configurable: true,
    });
    const offline = await performWebLookup('uncached offline phrase');
    expect(offline.status).toBe('offline');
  });

  it('ranks the context-matching definition first and demotes archaic senses', () => {
    const revelEntry: DictionaryEntry = {
      word: 'revel',
      source: 'dictionary',
      meanings: [
        {
          partOfSpeech: 'noun',
          definitions: [
            { definition: 'An instance of merrymaking; a celebration.' },
            { definition: 'A kind of dance.' },
            { definition: 'A wake for the dead.' },
          ],
          synonyms: [],
        },
        {
          partOfSpeech: 'verb',
          definitions: [
            { definition: 'To make merry; to have a happy, lively time.' },
            { definition: 'To take delight (in something).' },
          ],
          synonyms: ['carouse', 'celebrate'],
        },
      ],
    };

    const verbContext = rankDictionaryForContext(revelEntry, {
      sentence: 'Web page publishers revel in logging as many visits to their sites as possible.',
      before: 'Web page publishers',
      after: 'in logging as many visits to their sites as possible.',
    });
    expect(verbContext.bestMatch?.partOfSpeech).toBe('verb');
    expect(verbContext.bestMatch?.definition).toBe('To take delight (in something).');
    expect(verbContext.bestMatch?.reason).toContain('revel in');
    expect(verbContext.otherCount).toBe(4);

    const nounContext = rankDictionaryForContext(revelEntry, {
      sentence: 'They held a lively revel.',
      before: 'They held a lively',
      after: '',
    });
    expect(nounContext.bestMatch?.partOfSpeech).toBe('noun');

    const archaicEntry: DictionaryEntry = {
      word: 'nice',
      source: 'dictionary',
      meanings: [
        {
          partOfSpeech: 'adjective',
          definitions: [
            { definition: '(archaic) Foolish or silly.' },
            { definition: 'Pleasant or agreeable.' },
          ],
          synonyms: [],
        },
      ],
    };
    const rankedNice = rankDictionaryForContext(archaicEntry, {
      sentence: 'That is a very nice idea.',
      before: 'That is a very',
      after: 'idea.',
    });
    expect(rankedNice.bestMatch?.definition).toBe('Pleasant or agreeable.');
  });

  it('filters out Wikipedia disambiguation pages when a dictionary entry exists', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('dictionaryapi.dev')) {
        return new Response(
          JSON.stringify([
            {
              word: 'revel',
              meanings: [
                {
                  partOfSpeech: 'verb',
                  definitions: [{ definition: 'To take delight (in something).' }],
                  synonyms: [],
                },
              ],
            },
          ]),
          { status: 200 },
        );
      }
      if (url.includes('w/api.php')) {
        return new Response(
          JSON.stringify({
            query: {
              search: [{ title: 'Revel', pageid: 10, snippet: 'Revel may refer to:' }],
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes('page/summary/Revel')) {
        return new Response(
          JSON.stringify({
            type: 'disambiguation',
            title: 'Revel',
            description: 'Topics referred to by the same term',
            extract: 'Revel may refer to:',
          }),
          { status: 200 },
        );
      }
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await performWebLookup('revel');
    expect(res.status).toBe('ok');
    expect(res.dictionary?.word).toBe('revel');
    expect(res.wikiSummary).toBeNull();
    expect(res.wikiHits).toEqual([]);
  });
});
