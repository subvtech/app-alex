import type { OfflineVideoErrorBody, OfflineVideoErrorCode, OfflineVideoJobBody, OfflineVideoMedia } from './types';

/**
 * Transforma um link (YouTube/Instagram) em mídia local.
 * O navegador não consegue baixar dessas plataformas sozinho, então a
 * implementação padrão conversa com um endpoint do backend.
 */
export type VideoDownloader = (
  url: string,
  options: { signal?: AbortSignal; onProgress?: (percent: number | null) => void },
) => Promise<OfflineVideoMedia>;

export class VideoDownloadError extends Error {
  constructor(
    message: string,
    public readonly code: OfflineVideoErrorCode | 'network',
  ) {
    super(message);
    this.name = 'VideoDownloadError';
  }
}

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });

export type HeadersProvider = Record<string, string> | (() => Record<string, string> | Promise<Record<string, string>>);

export interface HttpDownloaderOptions {
  /** Padrão: "/api/video/offline". As consultas de progresso vão para "{endpoint}/jobs/{id}". */
  endpoint?: string;
  /** Cabeçalhos extras (ex.: Authorization) estáticos ou resolvidos dinamicamente a cada chamada. */
  headers?: HeadersProvider;
  credentials?: RequestCredentials;
  /** Intervalo entre consultas de progresso, em ms. Padrão: 1000. */
  pollInterval?: number;
}

export function createHttpDownloader(opts: HttpDownloaderOptions = {}): VideoDownloader {
  const endpoint = (opts.endpoint ?? '/api/video/offline').replace(/\/$/, '');
  const pollInterval = opts.pollInterval ?? 1000;

  const resolveHeaders = async (): Promise<Record<string, string>> => {
    if (!opts.headers) return {};
    return typeof opts.headers === 'function' ? await opts.headers() : opts.headers;
  };

  const call = async (input: string, init: RequestInit) => {
    const extraHeaders = await resolveHeaders();
    let response: Response;
    try {
      response = await fetch(input, {
        credentials: opts.credentials,
        ...init,
        headers: { ...extraHeaders, ...(init.headers ?? {}) },
      });
    } catch (err) {
      if ((err as Error).name === 'AbortError') throw err;
      throw new VideoDownloadError('Não foi possível falar com o servidor de mídia.', 'network');
    }

    const body = (await response.json().catch(() => null)) as
      | OfflineVideoMedia
      | OfflineVideoJobBody
      | OfflineVideoErrorBody
      | null;

    if (!response.ok || !body || 'error' in body) {
      const err = body && 'error' in body ? body : null;
      const fallbackCode: OfflineVideoErrorCode =
        response.status === 401 ? 'unauthorized' : response.status === 429 ? 'rate_limited' : 'download_failed';
      throw new VideoDownloadError(
        err?.error ?? `Falha no download (HTTP ${response.status}).`,
        err?.code ?? fallbackCode,
      );
    }

    return body;
  };

  return async (url, { signal, onProgress } = {}) => {
    let body = await call(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
      signal,
    });

    while ('job' in body) {
      onProgress?.(body.progress);
      await sleep(pollInterval, signal);
      body = await call(`${endpoint}/jobs/${encodeURIComponent(body.job)}`, { method: 'GET', signal });
    }

    onProgress?.(100);
    return body;
  };
}
