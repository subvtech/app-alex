import type { JSONContent } from '@tiptap/core';

export interface OfflineMediaEntry {
  path: string;
  sha256: string | null;
  kind: 'video' | 'poster' | 'subtitles';
}

/**
 * Lista os arquivos locais usados pelos vídeos de um documento (editor.getJSON()).
 * Use ao exportar a trilha como pacote desplugado: copie cada `path` para o pacote.
 *
 * `online` são os vídeos com o switch desligado (dependem de internet) e
 * `pending` os que estão com o switch ligado mas ainda sem arquivo.
 */
export function collectOfflineMedia(doc: JSONContent, typeName = 'offlineVideo') {
  const files = new Map<string, OfflineMediaEntry>();
  const online: { sourceUrl: string | null }[] = [];
  const pending: { sourceUrl: string | null; status: string }[] = [];

  const walk = (node: JSONContent) => {
    if (node.type === typeName) {
      const a = node.attrs ?? {};
      if (!a.sourceUrl) {
        return;
      }
      if (!a.offline) {
        online.push({ sourceUrl: a.sourceUrl ?? null });
      } else if (a.status === 'ready' && a.src) {
        files.set(a.src, { path: a.src, sha256: a.sha256 ?? null, kind: 'video' });
        if (a.poster) files.set(a.poster, { path: a.poster, sha256: null, kind: 'poster' });
        for (const t of a.tracks ?? []) files.set(t.src, { path: t.src, sha256: null, kind: 'subtitles' });
      } else {
        pending.push({ sourceUrl: a.sourceUrl ?? null, status: a.status ?? 'unknown' });
      }
    }
    node.content?.forEach(walk);
  };
  walk(doc);

  return {
    files: [...files.values()],
    online,
    pending,
    isFullyOffline: online.length === 0 && pending.length === 0,
  };
}
