import type { VideoProvider } from './video-url';

export interface OfflineTextTrack {
  /** Caminho relativo do .vtt, ex.: "media/3f2a…c9.pt.vtt". */
  src: string;
  /** Código do idioma (BCP 47), ex.: "pt-BR". */
  lang: string;
  label: string;
  /** true quando são legendas geradas automaticamente pelo YouTube. */
  auto: boolean;
}

/** Resultado do download, devolvido pelo servidor e gravado nos atributos do nó. */
export interface OfflineVideoMedia {
  provider: VideoProvider;
  videoId: string;
  /** Caminho relativo e portátil do vídeo, ex.: "media/3f2a…c9.mp4". */
  src: string;
  /** Caminho relativo da capa, ex.: "media/3f2a…c9.jpg". */
  poster: string | null;
  /** Legendas baixadas junto (YouTube). */
  tracks: OfflineTextTrack[];
  /** SHA-256 do arquivo de vídeo (endereçamento por conteúdo). */
  sha256: string;
  mimeType: string;
  size: number;
  width: number | null;
  height: number | null;
  /** Duração em segundos. */
  duration: number | null;
  title: string | null;
  /** Perfil (Instagram) ou canal (YouTube), para atribuição. */
  author: string | null;
  /** Legenda/descrição original, truncada. */
  caption: string | null;
  /** URL canônica de origem, guardada só como referência/atribuição. */
  sourceUrl: string;
  /** ISO 8601 do momento em que o arquivo foi salvo. */
  downloadedAt: string;
}

export type OfflineVideoErrorCode =
  | 'invalid_url'
  | 'no_video'
  | 'live_stream'
  | 'too_long'
  | 'too_large'
  | 'login_required'
  | 'unauthorized'
  | 'rate_limited'
  | 'quota_exceeded'
  | 'insufficient_disk'
  | 'timeout'
  | 'download_failed';

export interface OfflineVideoErrorBody {
  error: string;
  code: OfflineVideoErrorCode;
}

/** Resposta enquanto o download ainda está em andamento (HTTP 202). */
export interface OfflineVideoJobBody {
  job: string;
  status: 'running';
  /** 0–100, ou null se ainda não há estimativa. */
  progress: number | null;
}
