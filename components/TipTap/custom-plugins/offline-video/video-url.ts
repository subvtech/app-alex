/**
 * Reconhecimento de links de vídeo (Instagram e YouTube).
 *
 * Usado no editor (decidir se uma colagem vira vídeo e montar o player
 * incorporado) e no servidor (validar antes de chamar o yt-dlp).
 * O servidor NUNCA repassa a URL do usuário: reconstrói uma URL canônica a
 * partir do identificador, o que evita SSRF e injeção de argumentos.
 */

export type VideoProvider = 'instagram' | 'youtube';

export interface ParsedVideoUrl {
  provider: VideoProvider;
  /** Shortcode do Instagram ou id de 11 caracteres do YouTube. */
  videoId: string;
  /** Instagram: p | reel | tv. YouTube: video | short. */
  kind: string;
  /** URL usada para baixar e para atribuição. */
  canonicalUrl: string;
  /** URL do player incorporado (modo online). */
  embedUrl: string;
  /** Início em segundos (?t= do YouTube), se houver. */
  start: number | null;
}

// ---------------------------------------------------------------- Instagram

const IG_HOSTS = new Set(['instagram.com', 'www.instagram.com', 'm.instagram.com', 'instagr.am', 'www.instagr.am']);
// base64-url, começando por alfanumérico (nunca parece opção de linha de comando)
const IG_CODE = '[A-Za-z0-9][A-Za-z0-9_-]{4,63}';
const IG_PATH = new RegExp(`^/(?:[A-Za-z0-9._]{1,30}/)?(p|reel|reels|tv)/(${IG_CODE})/?$`);

// ------------------------------------------------------------------ YouTube

const YT_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);
const YT_SHORT_HOSTS = new Set(['youtu.be', 'www.youtu.be']);
const YT_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{10}$/;
const YT_PATH = /^\/(shorts|embed|live|v|e)\/([A-Za-z0-9_-]{11})\/?$/;

/** Converte "90", "90s", "1m30s", "1h2m3s" em segundos. */
function parseStart(value: string | null): number | null {
  if (!value) return null;
  if (/^\d+$/.test(value)) return Number(value) || null;
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(value);
  if (!m || !m[0]) return null;
  const s = Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  return s || null;
}

function toUrl(input: string): URL | null {
  if (typeof input !== 'string') return null;
  const raw = input.trim();
  if (raw.length === 0 || raw.length > 2048 || /\s/.test(raw)) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (url.username || url.password || url.port) return null;
    return url;
  } catch {
    return null;
  }
}

function parseInstagram(url: URL): ParsedVideoUrl | null {
  if (!IG_HOSTS.has(url.hostname.toLowerCase())) return null;
  const m = IG_PATH.exec(url.pathname);
  if (!m) return null;
  const kind = m[1] === 'reels' ? 'reel' : m[1];
  const code = m[2];
  return {
    provider: 'instagram',
    videoId: code,
    kind,
    canonicalUrl: `https://www.instagram.com/${kind}/${code}/`,
    embedUrl: `https://www.instagram.com/p/${code}/embed/`,
    start: null,
  };
}

function parseYouTube(url: URL): ParsedVideoUrl | null {
  const host = url.hostname.toLowerCase();
  let id: string | null = null;
  let kind = 'video';

  if (YT_SHORT_HOSTS.has(host)) {
    id = url.pathname.replace(/^\/|\/$/g, '');
  } else if (YT_HOSTS.has(host)) {
    if (url.pathname === '/watch' || url.pathname === '/watch/') {
      id = url.searchParams.get('v');
    } else {
      const m = YT_PATH.exec(url.pathname);
      if (m) {
        id = m[2];
        if (m[1] === 'shorts') kind = 'short';
      }
    }
  } else {
    return null;
  }

  if (!id || !YT_ID.test(id)) return null;
  const start = parseStart(url.searchParams.get('t') ?? url.searchParams.get('start'));
  return {
    provider: 'youtube',
    videoId: id,
    kind,
    canonicalUrl: `https://www.youtube.com/watch?v=${id}`,
    // youtube-nocookie: não grava cookies até o vídeo ser tocado
    embedUrl: `https://www.youtube-nocookie.com/embed/${id}${start ? `?start=${start}` : ''}`,
    start,
  };
}

export function parseVideoUrl(input: string): ParsedVideoUrl | null {
  const url = toUrl(input);
  if (!url) return null;
  return parseInstagram(url) ?? parseYouTube(url);
}

export function isSupportedVideoUrl(input: string): boolean {
  return parseVideoUrl(input) !== null;
}

/** Monta as URLs a partir de provedor + id (para nós já salvos). */
export function buildVideoUrls(provider: VideoProvider, videoId: string, start?: number | null) {
  return parseVideoUrl(
    provider === 'youtube'
      ? `https://www.youtube.com/watch?v=${videoId}${start ? `&t=${start}` : ''}`
      : `https://www.instagram.com/p/${videoId}/`,
  );
}

export const PROVIDER_LABEL: Record<VideoProvider, string> = {
  instagram: 'Instagram',
  youtube: 'YouTube',
};
