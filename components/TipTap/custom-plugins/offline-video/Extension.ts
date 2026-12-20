import { mergeAttributes, Node } from '@tiptap/core';
import type { Editor, JSONContent } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { Plugin, PluginKey, type EditorState, type Transaction } from '@tiptap/pm/state';
import { VueNodeViewRenderer } from '@tiptap/vue-3';

import { createHttpDownloader, type VideoDownloader } from './downloader';
import OfflineVideoView from './OfflineVideoView.vue';
import type { OfflineTextTrack, OfflineVideoMedia } from './types';
import { buildVideoUrls, parseVideoUrl, type VideoProvider } from './video-url';

/** Estado do arquivo local. O modo (offline/online) fica no atributo `offline`. */
export type OfflineVideoStatus = 'idle' | 'downloading' | 'ready' | 'error';

export interface OfflineVideoAttrs {
  id: string | null;
  provider: VideoProvider | null;
  videoId: string | null;
  sourceUrl: string | null;
  /** Início em segundos (?t= do YouTube). */
  start: number | null;
  /** Switch: true = tocar do arquivo local; false = player incorporado da plataforma. */
  offline: boolean;
  status: OfflineVideoStatus;
  src: string | null;
  poster: string | null;
  tracks: OfflineTextTrack[];
  sha256: string | null;
  mimeType: string | null;
  size: number | null;
  width: number | null;
  height: number | null;
  duration: number | null;
  title: string | null;
  author: string | null;
  caption: string | null;
  downloadedAt: string | null;
  error: string | null;
}

export interface OfflineVideoOptions {
  /** Valor do switch para vídeos recém-adicionados. Padrão: false (entra online). */
  offlineByDefault: boolean;
  /** Como transformar o link em mídia local. Padrão: POST /api/video/offline com progresso. */
  downloader: VideoDownloader;
  /** Converte "media/abc.mp4" em URL utilizável. Padrão: prefixa "/". */
  resolveMediaUrl: (path: string) => string;
  /** Provedores aceitos na colagem e no input inline. Padrão: ambos. */
  providers: VideoProvider[];
  /** Mostrar o link para o original na legenda (atribuição). */
  showSourceLink: boolean;
  /** Permitir que o autor da trilha troque o switch. false = sempre o valor padrão. */
  allowToggle: boolean;
  /** Callback reativo opcional (alinhado com as demais extensões do app-alex). */
  readOnly?: () => boolean;
  /** Formata a mensagem de erro antes de gravar no nó / exibir. */
  formatError?: (error: Error) => string;
  HTMLAttributes: Record<string, unknown>;
  onDownloaded?: (media: OfflineVideoMedia, editor: Editor) => void;
  onError?: (error: Error, url: string, editor: Editor) => void;
}

type Listener = () => void;

export interface OfflineVideoStorage {
  inFlight: Map<string, AbortController>;
  /** Resultados desta sessão (desfazer/refazer/religar o switch não baixam de novo). */
  results: Map<string, OfflineVideoMedia>;
  progress: Map<string, number | null>;
  listeners: Set<Listener>;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    offlineVideo: {
      /** Insere um vídeo do YouTube/Instagram a partir do link. */
      insertVideo: (options: { url: string; offline?: boolean }) => ReturnType;
      /** Define ou substitui a URL de um nó (ex.: inserido pelo menu "/"). */
      setVideoUrl: (id: string, url: string, offline?: boolean) => ReturnType;
      /** Liga/desliga o switch "Guardar offline" de um vídeo. */
      setVideoOffline: (id: string, offline: boolean) => ReturnType;
      /** Tenta de novo um download que falhou. */
      retryVideoDownload: (id: string) => ReturnType;
    };
  }

  interface Storage {
    offlineVideo: OfflineVideoStorage;
  }
}

const pluginKey = new PluginKey('offlineVideo');

export const newOfflineVideoId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

const toNumber = (value: string | null) => {
  if (value === null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const dataAttr = (name: string, kind: 'string' | 'number' = 'string', legacy?: string) => ({
  default: null,
  rendered: false,
  parseHTML: (el: HTMLElement) => {
    const v = el.getAttribute(`data-${name}`) ?? (legacy ? el.getAttribute(`data-${legacy}`) : null);
    return kind === 'number' ? toNumber(v) : v;
  },
});

const isLegacy = (el: HTMLElement) => el.getAttribute('data-type') === 'instagram-video';

function findById(doc: PMNode, typeName: string, id: string) {
  const found: { node: PMNode; pos: number }[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === typeName && node.attrs.id === id) found.push({ node, pos });
    return node.isBlock && node.type.name !== typeName;
  });
  return found;
}

function patchById(editor: Editor, typeName: string, id: string, patch: Partial<OfflineVideoAttrs>) {
  if (editor.isDestroyed) return;
  const { state, view } = editor;
  const matches = findById(state.doc, typeName, id);
  if (matches.length === 0) return;
  const tr = state.tr;
  for (const { node, pos } of matches) tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...patch });
  // Download não é ação do usuário: fica fora do histórico local de desfazer.
  tr.setMeta('addToHistory', false);
  view.dispatch(tr);
}

function mediaToAttrs(media: OfflineVideoMedia): Partial<OfflineVideoAttrs> {
  return {
    status: 'ready',
    provider: media.provider,
    videoId: media.videoId,
    src: media.src,
    poster: media.poster,
    tracks: media.tracks ?? [],
    sha256: media.sha256,
    mimeType: media.mimeType,
    size: media.size,
    width: media.width,
    height: media.height,
    duration: media.duration,
    title: media.title,
    author: media.author,
    caption: media.caption,
    sourceUrl: media.sourceUrl,
    downloadedAt: media.downloadedAt,
    error: null,
  };
}

/** URL do player incorporado para um nó salvo. */
export function embedUrlFor(attrs: Pick<OfflineVideoAttrs, 'provider' | 'videoId' | 'start'>) {
  if (!attrs.provider || !attrs.videoId) return null;
  return buildVideoUrls(attrs.provider, attrs.videoId, attrs.start)?.embedUrl ?? null;
}

export const OfflineVideo = Node.create<OfflineVideoOptions, OfflineVideoStorage>({
  name: 'offlineVideo',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,

  addOptions() {
    return {
      offlineByDefault: false,
      downloader: createHttpDownloader(),
      resolveMediaUrl: (path: string) => (/^(https?:|blob:|data:|\/)/.test(path) ? path : `/${path}`),
      providers: ['youtube', 'instagram'],
      showSourceLink: true,
      allowToggle: true,
      readOnly: undefined,
      formatError: undefined,
      HTMLAttributes: {},
      onDownloaded: undefined,
      onError: undefined,
    };
  },

  addStorage() {
    return { inFlight: new Map(), results: new Map(), progress: new Map(), listeners: new Set() };
  },

  addAttributes() {
    return {
      id: dataAttr('id'),
      provider: {
        default: null,
        rendered: false,
        parseHTML: (el: HTMLElement) => el.getAttribute('data-provider') ?? (isLegacy(el) ? 'instagram' : null),
      },
      videoId: dataAttr('video-id', 'string', 'shortcode'),
      sourceUrl: dataAttr('source-url'),
      start: dataAttr('start', 'number'),
      offline: {
        default: false,
        rendered: false,
        parseHTML: (el: HTMLElement) => {
          const v = el.getAttribute('data-offline');
          if (v === 'true' || v === 'false') return v === 'true';
          return el.getAttribute('data-status') !== 'link'; // v0.1: "link" = só link
        },
      },
      status: {
        default: 'idle',
        rendered: false,
        parseHTML: (el: HTMLElement) => {
          const s = el.getAttribute('data-status');
          if (s === 'ready' || s === 'error' || s === 'downloading' || s === 'idle') return s;
          return el.querySelector('video') ? 'ready' : 'idle';
        },
      },
      src: dataAttr('src'),
      poster: dataAttr('poster'),
      tracks: {
        default: () => [],
        rendered: false,
        parseHTML: (el: HTMLElement) => {
          try {
            const v = JSON.parse(el.getAttribute('data-tracks') ?? '[]');
            return Array.isArray(v) ? v : [];
          } catch {
            return [];
          }
        },
      },
      sha256: dataAttr('sha256'),
      mimeType: dataAttr('mime-type'),
      size: dataAttr('size', 'number'),
      width: dataAttr('width', 'number'),
      height: dataAttr('height', 'number'),
      duration: dataAttr('duration', 'number'),
      title: dataAttr('title'),
      author: dataAttr('author'),
      caption: dataAttr('caption'),
      downloadedAt: dataAttr('downloaded-at'),
      error: dataAttr('error'),
    };
  },

  parseHTML() {
    return [{ tag: 'figure[data-type="offline-video"]' }, { tag: 'figure[data-type="instagram-video"]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const a = node.attrs as OfflineVideoAttrs;
    const { resolveMediaUrl, showSourceLink } = this.options;

    const data: Record<string, string> = { 'data-type': 'offline-video' };
    const map: [keyof OfflineVideoAttrs, string][] = [
      ['id', 'id'],
      ['provider', 'provider'],
      ['videoId', 'video-id'],
      ['sourceUrl', 'source-url'],
      ['start', 'start'],
      ['offline', 'offline'],
      ['status', 'status'],
      ['src', 'src'],
      ['poster', 'poster'],
      ['sha256', 'sha256'],
      ['mimeType', 'mime-type'],
      ['size', 'size'],
      ['width', 'width'],
      ['height', 'height'],
      ['duration', 'duration'],
      ['title', 'title'],
      ['author', 'author'],
      ['caption', 'caption'],
      ['downloadedAt', 'downloaded-at'],
      ['error', 'error'],
    ];
    for (const [key, attr] of map) {
      const v = a[key];
      if (v !== null && v !== undefined && v !== '') data[`data-${attr}`] = String(v);
    }
    if (a.tracks?.length) data['data-tracks'] = JSON.stringify(a.tracks);

    const figure = mergeAttributes(
      { class: `offline-video offline-video--${a.provider ?? 'unknown'}` },
      this.options.HTMLAttributes,
      HTMLAttributes,
      data,
    );

    if (!a.sourceUrl) {
      return ['figure', figure];
    }

    const caption: unknown[] = [];
    if (a.title) caption.push(['strong', { class: 'offline-video__title' }, a.title]);
    if (a.author) {
      caption.push([
        'span',
        { class: 'offline-video__author' },
        a.provider === 'instagram' ? `@${a.author}` : a.author,
      ]);
    }
    if (a.caption) caption.push(['span', { class: 'offline-video__text' }, a.caption]);
    if (showSourceLink && a.sourceUrl) {
      caption.push(['a', { href: a.sourceUrl, rel: 'noopener noreferrer', target: '_blank' }, 'Ver original']);
    }

    // Modo offline com arquivo pronto: <video> local, sem nenhuma dependência externa.
    if (a.offline && a.status === 'ready' && a.src) {
      const video: Record<string, string> = {
        src: resolveMediaUrl(a.src),
        controls: '',
        preload: 'metadata',
        playsinline: '',
      };
      if (a.poster) video.poster = resolveMediaUrl(a.poster);
      if (a.width) video.width = String(a.width);
      if (a.height) video.height = String(a.height);
      if (a.tracks?.length) video.crossorigin = 'anonymous';
      const tracks = (a.tracks ?? []).map((t, i) => [
        'track',
        {
          kind: 'subtitles',
          src: resolveMediaUrl(t.src),
          srclang: t.lang,
          label: t.label,
          ...(i === 0 && !t.auto ? { default: '' } : {}),
        },
      ]);
      return ['figure', figure, ['video', video, ...tracks], ['figcaption', {}, ...caption]] as never;
    }

    // Modo online: player incorporado da plataforma.
    const embed = !a.offline ? embedUrlFor(a) : null;
    if (embed) {
      const vertical = a.provider === 'instagram' || Boolean(a.width && a.height && a.height > a.width);
      return [
        'figure',
        figure,
        [
          'iframe',
          {
            src: embed,
            title: a.title ?? `Vídeo do ${a.provider === 'youtube' ? 'YouTube' : 'Instagram'}`,
            width: vertical ? '360' : '560',
            height: vertical ? '640' : '315',
            loading: 'lazy',
            frameborder: '0',
            allow: 'accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen',
            allowfullscreen: '',
            referrerpolicy: 'strict-origin-when-cross-origin',
          },
        ],
        ['figcaption', {}, ...caption],
      ] as never;
    }

    // Offline, mas o arquivo ainda não existe: só o link de referência.
    return [
      'figure',
      figure,
      ['figcaption', {}, ['a', { href: a.sourceUrl, rel: 'noopener noreferrer' }, a.sourceUrl]],
    ] as never;
  },

  addNodeView() {
    return VueNodeViewRenderer(OfflineVideoView);
  },

  addCommands() {
    const setAttrs =
      (id: string, fn: (attrs: OfflineVideoAttrs) => Partial<OfflineVideoAttrs> | null) =>
      ({ tr, state, dispatch }: { tr: Transaction; state: EditorState; dispatch?: (tr: Transaction) => void }) => {
        const matches = findById(state.doc, this.name, id);
        if (matches.length === 0) return false;
        let changed = false;
        for (const { node, pos } of matches) {
          const patch = fn(node.attrs as OfflineVideoAttrs);
          if (!patch) continue;
          if (dispatch) {
            tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...patch });
          }
          changed = true;
        }
        return changed;
      };

    return {
      insertVideo:
        ({ url, offline }) =>
        ({ commands }) => {
          const parsed = parseVideoUrl(url);
          if (!parsed || !this.options.providers.includes(parsed.provider)) return false;
          const isOffline = this.options.allowToggle
            ? offline ?? this.options.offlineByDefault
            : this.options.offlineByDefault;
          return commands.insertContent({
            type: this.name,
            attrs: {
              id: newOfflineVideoId(),
              provider: parsed.provider,
              videoId: parsed.videoId,
              sourceUrl: parsed.canonicalUrl,
              start: parsed.start,
              offline: isOffline,
              status: isOffline ? 'downloading' : 'idle',
            } satisfies Partial<OfflineVideoAttrs>,
          });
        },

      setVideoUrl: (id, url, offline) => {
        const parsed = parseVideoUrl(url);
        if (!parsed || !this.options.providers.includes(parsed.provider)) {
          return () => false;
        }
        const isOffline = this.options.allowToggle
          ? offline ?? this.options.offlineByDefault
          : this.options.offlineByDefault;
        return setAttrs(id, () => {
          this.storage.inFlight.get(id)?.abort();
          this.storage.results.delete(id);
          return {
            provider: parsed.provider,
            videoId: parsed.videoId,
            sourceUrl: parsed.canonicalUrl,
            start: parsed.start,
            offline: isOffline,
            status: isOffline ? 'downloading' : 'idle',
            src: null,
            poster: null,
            tracks: [],
            sha256: null,
            mimeType: null,
            size: null,
            width: null,
            height: null,
            duration: null,
            title: null,
            author: null,
            caption: null,
            downloadedAt: null,
            error: null,
          };
        });
      },

      setVideoOffline: (id, offline) =>
        setAttrs(id, (a) => {
          if (!a.sourceUrl) return null;
          if (!offline) this.storage.inFlight.get(id)?.abort();
          return {
            offline,
            status: a.status === 'ready' ? 'ready' : offline ? 'downloading' : 'idle',
            error: null,
          };
        }),

      retryVideoDownload: (id) =>
        setAttrs(id, (a) => {
          if (!a.sourceUrl) return null;
          this.storage.results.delete(id);
          return { offline: true, status: 'downloading', error: null };
        }),
    };
  },

  onDestroy() {
    for (const controller of this.storage.inFlight.values()) controller.abort();
    this.storage.inFlight.clear();
    this.storage.progress.clear();
    this.storage.listeners.clear();
  },

  addProseMirrorPlugins() {
    const { editor, name: typeName, options: extOptions, storage } = this;

    const notify = () => storage.listeners.forEach((l) => l());
    const setProgress = (id: string, value: number | null | undefined) => {
      if (value === undefined) storage.progress.delete(id);
      else storage.progress.set(id, value);
      notify();
    };

    const startDownload = (id: string, sourceUrl: string) => {
      if (storage.inFlight.has(id)) return;

      const cached = storage.results.get(id);
      if (cached) {
        queueMicrotask(() => patchById(editor, typeName, id, mediaToAttrs(cached)));
        return;
      }

      const controller = new AbortController();
      storage.inFlight.set(id, controller);
      setProgress(id, null);

      extOptions
        .downloader(sourceUrl, { signal: controller.signal, onProgress: (p) => setProgress(id, p) })
        .then(
          (media) => {
            if (storage.inFlight.get(id) === controller) storage.inFlight.delete(id);
            if (controller.signal.aborted || editor.isDestroyed) return;
            storage.results.set(id, media);
            patchById(editor, typeName, id, mediaToAttrs(media));
            extOptions.onDownloaded?.(media, editor);
          },
          (err: Error) => {
            if (storage.inFlight.get(id) === controller) storage.inFlight.delete(id);
            if (controller.signal.aborted || editor.isDestroyed) return;
            const message = extOptions.formatError ? extOptions.formatError(err) : err.message || 'Falha no download.';
            patchById(editor, typeName, id, { status: 'error', error: message });
            extOptions.onError?.(err, sourceUrl, editor);
          },
        )
        .finally(() => {
          if (storage.inFlight.get(id) === controller) storage.inFlight.delete(id);
          setProgress(id, undefined);
        });
    };

    /**
     * Inicia downloads pendentes (switch ligado, rascunhos reabertos, refazer…)
     * e cancela os que não fazem mais sentido (switch desligado, vídeo removido).
     */
    const scan = (doc: PMNode) => {
      if (editor.isDestroyed) return;
      const wanted = new Set<string>();
      doc.descendants((node) => {
        if (node.type.name !== typeName) return node.isBlock;
        const a = node.attrs as OfflineVideoAttrs;
        if (!a.offline || !a.sourceUrl || a.status === 'ready' || a.status === 'error') return false;
        if (!a.id) {
          // conteúdo sem id (HTML antigo ou colado): ganha um id e o próximo ciclo baixa
          queueMicrotask(() => {
            if (editor.isDestroyed) return;
            const { state, view } = editor;
            state.doc.descendants((n, pos) => {
              if (n !== node) return true;
              view.dispatch(
                state.tr
                  .setNodeMarkup(pos, undefined, { ...n.attrs, id: newOfflineVideoId() })
                  .setMeta('addToHistory', false),
              );
              return false;
            });
          });
          return false;
        }
        wanted.add(a.id);
        if (a.status === 'idle') {
          queueMicrotask(() => patchById(editor, typeName, a.id!, { status: 'downloading' }));
        }
        startDownload(a.id, a.sourceUrl);
        return false;
      });
      for (const [id, controller] of storage.inFlight) {
        if (!wanted.has(id)) {
          controller.abort();
          storage.inFlight.delete(id);
          setProgress(id, undefined);
        }
      }
    };

    const isEditable = () => (extOptions.readOnly ? !extOptions.readOnly() : editor.isEditable);

    return [
      new Plugin({
        key: pluginKey,
        props: {
          handlePaste(view, event) {
            if (!isEditable()) return false;
            const text = event.clipboardData?.getData('text/plain')?.trim();
            if (!text) return false;
            if (view.state.selection.$from.parent.type.spec.code) return false;
            const parsed = parseVideoUrl(text);
            if (!parsed || !extOptions.providers.includes(parsed.provider)) return false;
            event.preventDefault();
            return editor.commands.insertVideo({ url: text });
          },
        },
        view(view) {
          if (isEditable()) queueMicrotask(() => scan(view.state.doc));
          return {
            update(updatedView, prevState) {
              if (isEditable() && updatedView.state.doc !== prevState.doc) scan(updatedView.state.doc);
            },
          };
        },
      }),
    ];
  },
});

/**
 * Converte documentos JSON da v0.1 (nó "instagramVideo") para o nó atual.
 * Documentos em HTML não precisam: o parseHTML já reconhece o formato antigo.
 */
export function migrateLegacyVideoNodes(doc: JSONContent): JSONContent {
  const walk = (node: JSONContent): JSONContent => {
    if (node.type === 'instagramVideo') {
      const a = (node.attrs ?? {}) as Record<string, unknown>;
      return {
        type: 'offlineVideo',
        attrs: {
          ...a,
          provider: 'instagram',
          videoId: a.shortcode ?? null,
          offline: a.status !== 'link',
          status: a.status === 'link' ? 'idle' : a.status,
          tracks: [],
          title: null,
          start: null,
          shortcode: undefined,
        },
      };
    }
    return node.content ? { ...node, content: node.content.map(walk) } : node;
  };
  return walk(doc);
}

export default OfflineVideo;
