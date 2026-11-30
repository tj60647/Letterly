/**
 * @file src/__tests__/api/no-content-in-logs.test.ts
 * @description The server's logs never carry what people type or what the models write.
 * @author Thomas J McLeish
 * @copyright (c) 2026 Thomas J McLeish
 * @license MIT
 *
 * Vercel keeps every line an API route writes to the console, and whoever runs the site can read them. The routes used
 * to write the rough notes, chat messages, style references, suggestions and the generated letter there in full. Each
 * test below sends text marked USER_TEXT in every field a person types, makes every model reply carry GENERATED_TEXT,
 * and fails if either mark reaches any console call. The error cases make the error itself carry the person's text, as
 * an OpenRouter moderation refusal does (it quotes the flagged input), and a JSON parse error does (it quotes the reply).
 */

import { inspect } from 'node:util';
import { createMockRequest } from '../utils/test-helpers';
import { POST as generate } from '@/app/api/generate/route';
import { POST as refine } from '@/app/api/refine/route';
import { POST as detectTone } from '@/app/api/detect-tone/route';
import { POST as detectImage } from '@/app/api/detect-image/route';
import { POST as matchSuggestions } from '@/app/api/match-suggestions/route';
import { POST as matchSuggestionsAgent } from '@/app/api/match-suggestions-agent/route';
import { POST as recommendLength } from '@/app/api/recommend-length/route';
import { POST as score } from '@/app/api/score/route';
import { POST as suggest } from '@/app/api/suggest/route';
import { POST as syncNotes } from '@/app/api/sync-notes/route';

const USER_TEXT = 'USER-SENTINEL';
const GENERATED_TEXT = 'GENERATED-SENTINEL';

jest.mock('@/lib/models', () => {
  const actual = jest.requireActual('@/lib/models');
  return {
    ...actual,
    createOpenAIClient: jest.fn(() => ({ embeddings: { create: mockEmbeddingsCreate } })),
    callWithFallback: jest.fn(),
  };
});

const mockEmbeddingsCreate = jest.fn();

jest.mock('@google/genai', () => ({
  GoogleGenAI: jest.fn().mockImplementation(() => ({
    models: {
      generateContent: jest.fn(async () => ({
        candidates: [
          { content: { parts: [{ inlineData: { mimeType: 'image/png', data: 'GENERATED-SENTINEL-IMAGE-BYTES' } }] } },
        ],
      })),
    },
  })),
}));

type Route = (req: ReturnType<typeof createMockRequest>) => Promise<Response>;

const { callWithFallback } = jest.requireMock('@/lib/models') as { callWithFallback: jest.Mock };

const CONSOLE_METHODS = ['log', 'info', 'warn', 'error', 'debug'] as const;
let logged: string[] = [];
let spies: jest.SpyInstance[] = [];
const realFetch = global.fetch;

/** The app's own routes call each other (generate → detect-image, refine → detect-tone); answer as a model would. */
function internalFetch(url: RequestInfo | URL): Promise<Response> {
  const json = (body: unknown) =>
    new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  const path = String(url);
  if (path.endsWith('/api/detect-image')) {
    return Promise.resolve(json({ imageSubject: `${GENERATED_TEXT} subject`, usedModel: 'test-model' }));
  }
  if (path.endsWith('/api/detect-tone')) {
    return Promise.resolve(json({ tone: `${GENERATED_TEXT} tone`, isNewTone: true, usedModel: 'test-model' }));
  }
  return Promise.reject(new Error(`unexpected fetch in test: ${path}`));
}

beforeEach(() => {
  logged = [];
  spies = CONSOLE_METHODS.map((method) =>
    jest.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      logged.push(args.map((a) => (typeof a === 'string' ? a : inspect(a, { depth: 10 }))).join(' '));
    })
  );
  callWithFallback.mockReset();
  mockEmbeddingsCreate.mockReset();
  mockEmbeddingsCreate.mockImplementation(async ({ input }: { input: string[] }) => ({
    data: input.map((_, i) => ({ embedding: i === 0 ? [1, 0, 0] : [1, 0.2 * i, 0] })),
  }));
  global.fetch = jest.fn(internalFetch) as unknown as typeof fetch;
});

afterEach(() => {
  spies.forEach((spy) => spy.mockRestore());
  global.fetch = realFetch;
});

function leaked(): string[] {
  return logged.filter((line) => line.includes(USER_TEXT) || line.includes(GENERATED_TEXT));
}

/** Every chat-model call answers with text the model "wrote". */
function modelReplies(content: string) {
  callWithFallback.mockResolvedValue({ content, usedModel: 'test-model' });
}

/** Every model call fails with an error that quotes the person's text, as a moderation refusal does. */
function modelFailsQuotingInput() {
  const refusal = Object.assign(new Error(`403 flagged input: "${USER_TEXT} my private notes"`), {
    name: 'PermissionDeniedError',
    status: 403,
  });
  callWithFallback.mockRejectedValue(refusal);
  mockEmbeddingsCreate.mockRejectedValue(refusal);
}

const cases: Array<{ name: string; route: Route; body: Record<string, unknown>; reply: string }> = [
  {
    name: 'generate',
    route: generate,
    body: {
      recipient: `${USER_TEXT} Ann`,
      sender: `${USER_TEXT} Bo`,
      tone: 'Professional',
      length: 'Medium',
      roughNotes: `- ${USER_TEXT} I need to resign\n- add an illustration of a ${USER_TEXT} cat`,
      styleExample: `${USER_TEXT} my usual style`,
    },
    reply: `Dear Ann, ${GENERATED_TEXT} the letter.`,
  },
  {
    name: 'refine',
    route: refine,
    body: {
      roughNotes: `${USER_TEXT} my notes`,
      instructions: `${USER_TEXT} make it warmer`,
      conversationHistory: [{ role: 'user', text: `${USER_TEXT} earlier request` }],
      existingTones: ['Professional'],
    },
    reply: `${GENERATED_TEXT} refined notes`,
  },
  {
    name: 'detect-tone',
    route: detectTone,
    body: { message: `${USER_TEXT} make it sassy`, existingTones: ['Professional'] },
    reply: `${GENERATED_TEXT}-tone`,
  },
  {
    name: 'detect-image',
    route: detectImage,
    body: { message: `${USER_TEXT} add a picture of my dog` },
    reply: `${GENERATED_TEXT} a dog`,
  },
  {
    name: 'match-suggestions',
    route: matchSuggestions,
    body: { chatInput: `${USER_TEXT} add the date`, suggestions: [`${GENERATED_TEXT} one`, `${GENERATED_TEXT} two`] },
    reply: '',
  },
  {
    name: 'match-suggestions-agent',
    route: matchSuggestionsAgent,
    body: { chatInput: `${USER_TEXT} add the date`, suggestions: [`${GENERATED_TEXT} one`] },
    reply: `[{"index":0,"score":0.9}] ${GENERATED_TEXT}`,
  },
  {
    name: 'recommend-length',
    route: recommendLength,
    body: { roughNotes: `${USER_TEXT} these notes are long enough to judge` },
    reply: `Medium, ${GENERATED_TEXT}`,
  },
  {
    name: 'score',
    route: score,
    body: { roughNotes: `${USER_TEXT} my notes`, letter: `${GENERATED_TEXT} the letter` },
    reply: '',
  },
  {
    name: 'suggest',
    route: suggest,
    body: {
      roughNotes: `${USER_TEXT} my notes here`,
      recipient: `${USER_TEXT} Ann`,
      generatedLetter: `${GENERATED_TEXT} the letter`,
      styleExample: `${USER_TEXT} style`,
    },
    reply: `{"suggestions":["${GENERATED_TEXT} add a date"]}`,
  },
  {
    name: 'sync-notes',
    route: syncNotes,
    body: { editedLetter: `${GENERATED_TEXT} letter with ${USER_TEXT} edits`, roughNotes: `${USER_TEXT} notes` },
    reply: `- ${GENERATED_TEXT} new point`,
  },
];

describe('API logs carry no letter content', () => {
  it.each(cases)('$name logs a summary without the text', async ({ route, body, reply }) => {
    modelReplies(reply);

    const res = await route(createMockRequest(body));

    expect(res.status).toBe(200);
    expect(leaked()).toEqual([]);
    // Still useful for debugging: the route says something about the request.
    expect(logged.length).toBeGreaterThan(0);
  });

  it.each(cases)('$name logs the error kind, not its message, when the model call fails', async ({ route, body }) => {
    modelFailsQuotingInput();

    await route(createMockRequest(body));

    expect(leaked()).toEqual([]);
    expect(logged.join('\n')).toMatch(/PermissionDeniedError/);
  });

  it('suggest logs no text when the reply is not JSON and the parse error quotes it', async () => {
    modelReplies(`Here are ${GENERATED_TEXT} ideas:\n- ${GENERATED_TEXT} add a date`);

    const res = await suggest(createMockRequest({ roughNotes: `${USER_TEXT} my notes here` }));
    const data = await res.json();

    expect(data.suggestions).toEqual([`${GENERATED_TEXT} add a date`]);
    expect(leaked()).toEqual([]);
    expect(logged.join('\n')).toMatch(/SyntaxError/);
  });

  it('suggest logs no text when the repaired JSON is used', async () => {
    modelReplies(`Sure: ['${GENERATED_TEXT} one', '${GENERATED_TEXT} two',]`);

    const res = await suggest(createMockRequest({ roughNotes: `${USER_TEXT} my notes here` }));
    const data = await res.json();

    expect(data.suggestions).toEqual([`${GENERATED_TEXT} one`, `${GENERATED_TEXT} two`]);
    expect(leaked()).toEqual([]);
  });
});
