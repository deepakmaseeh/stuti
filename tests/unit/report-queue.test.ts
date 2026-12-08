import { afterEach, describe, expect, it, vi } from 'vitest';
import { submitReport, type MistakeReport } from '../../src/lib/report-queue';

const sample: MistakeReport = {
  id: 'r-test-1',
  createdAt: '2026-12-08T00:00:00.000Z',
  songId: 'hi-aadi-aur-ant-tu-hi-hai',
  title: 'आदि और अन्त',
  kind: 'spelling',
  appVersion: '0.1.0',
  dataVersion: '1',
  url: 'https://example.test/song/hi-aadi-aur-ant-tu-hi-hai/',
};

function later(fn: () => void) {
  queueMicrotask(fn);
}

/** Minimal IndexedDB stub so enqueue/remove do not throw in vitest. */
function stubIdb() {
  const store = new Map<string, MistakeReport>();
  vi.stubGlobal('indexedDB', {
    open: () => {
      const db = {
        objectStoreNames: { contains: () => true },
        createObjectStore: () => {},
        transaction: (_name: string, mode: IDBTransactionMode) => {
          const tx = {
            objectStore: () => ({
              put: (r: MistakeReport) => {
                if (mode === 'readwrite') store.set(r.id, r);
              },
              delete: (id: string) => {
                if (mode === 'readwrite') store.delete(id);
              },
              getAll: () => {
                const req = {
                  result: [...store.values()],
                  onsuccess: null as null | (() => void),
                  onerror: null as null | (() => void),
                };
                later(() => req.onsuccess?.());
                return req;
              },
            }),
            oncomplete: null as null | (() => void),
            onerror: null as null | (() => void),
          };
          later(() => tx.oncomplete?.());
          return tx;
        },
        close: () => {},
      };
      const req = {
        result: db,
        onupgradeneeded: null as null | (() => void),
        onsuccess: null as null | (() => void),
        onerror: null as null | (() => void),
        error: null,
      };
      later(() => {
        req.onupgradeneeded?.();
        req.onsuccess?.();
      });
      return req;
    },
  });
  return store;
}

describe('submitReport', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('returns ok when the worker accepts the report', async () => {
    stubIdb();
    vi.stubGlobal('navigator', { onLine: true });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 204 })));
    await expect(submitReport(sample)).resolves.toBe('ok');
  });

  it('queues when offline', async () => {
    const store = stubIdb();
    vi.stubGlobal('navigator', { onLine: false });
    await expect(submitReport({ ...sample, id: 'r-offline' })).resolves.toBe('queued');
    expect(store.has('r-offline')).toBe(true);
  });

  it('returns error on 400 without queueing', async () => {
    const store = stubIdb();
    vi.stubGlobal('navigator', { onLine: true });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ error: 'bad' }), { status: 400 })),
    );
    await expect(submitReport({ ...sample, id: 'r-400' })).resolves.toBe('error');
    expect(store.has('r-400')).toBe(false);
  });

  it('queues on 404 (worker missing)', async () => {
    const store = stubIdb();
    vi.stubGlobal('navigator', { onLine: true });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 404 })));
    await expect(submitReport({ ...sample, id: 'r-404' })).resolves.toBe('queued');
    expect(store.has('r-404')).toBe(true);
  });
});
