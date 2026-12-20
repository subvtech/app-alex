import { Editor } from '@tiptap/core';
import { StarterKit } from '@tiptap/starter-kit';
import { describe, expect, it, vi } from 'vitest';

import { collectOfflineMedia } from '../../../../components/TipTap/custom-plugins/offline-video/collect-media';
import {
  OfflineVideo,
  migrateLegacyVideoNodes,
} from '../../../../components/TipTap/custom-plugins/offline-video/Extension';
import type { OfflineVideoMedia } from '../../../../components/TipTap/custom-plugins/offline-video/types';

const sampleMedia: OfflineVideoMedia = {
  provider: 'youtube',
  videoId: 'dQw4w9WgXcQ',
  src: 'media/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.mp4',
  poster: 'media/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.jpg',
  tracks: [
    {
      src: 'media/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.pt.vtt',
      lang: 'pt',
      label: 'Português',
      auto: false,
    },
  ],
  sha256: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
  mimeType: 'video/mp4',
  size: 123456,
  width: 640,
  height: 360,
  duration: 12,
  title: 'Aula Teste',
  author: 'Canal Teste',
  caption: 'Descrição teste',
  sourceUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  downloadedAt: '2026-12-19T12:00:00.000Z',
};

const flushMicrotasks = async () => {
  await Promise.resolve();
  await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 10));
};

function createEditor(overrides = {}) {
  const downloader = vi.fn(() => Promise.resolve(sampleMedia));
  const editor = new Editor({
    extensions: [
      StarterKit,
      OfflineVideo.configure({
        offlineByDefault: false,
        allowToggle: true,
        downloader,
        resolveMediaUrl: (p) => `https://video-test.projetoalex.cc/${p}`,
        ...overrides,
      }),
    ],
    content: '<p></p>',
  });
  return { editor, downloader };
}

describe('OfflineVideo extension (TipTap v2.5.7)', () => {
  it('insere YouTube online por padrão sem chamar downloader', async () => {
    const { editor, downloader } = createEditor();
    const ok = editor.commands.insertVideo({ url: 'https://youtu.be/dQw4w9WgXcQ?t=30' });
    expect(ok).toBe(true);
    await flushMicrotasks();

    const json = editor.getJSON();
    const node = json.content?.find((n) => n.type === 'offlineVideo');
    expect(node?.attrs).toMatchObject({
      provider: 'youtube',
      videoId: 'dQw4w9WgXcQ',
      start: 30,
      offline: false,
      status: 'idle',
    });
    expect(downloader).not.toHaveBeenCalled();

    const html = editor.getHTML();
    expect(html).toContain('iframe');
    expect(html).toContain('youtube-nocookie.com/embed/dQw4w9WgXcQ?start=30');
    editor.destroy();
  });

  it('rejeita URLs inválidas ou Vimeo em insertVideo', () => {
    const { editor } = createEditor();
    expect(editor.commands.insertVideo({ url: 'https://vimeo.com/123456' })).toBe(false);
    expect(editor.commands.insertVideo({ url: 'not-a-url' })).toBe(false);
    editor.destroy();
  });

  it('baixa ao ligar switch, renderiza <video> + <track> e faz round-trip de HTML', async () => {
    const { editor, downloader } = createEditor();
    editor.commands.insertVideo({ url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' });
    const nodeId = editor.getJSON().content?.find((n) => n.type === 'offlineVideo')?.attrs?.id as string;
    expect(nodeId).toBeTruthy();

    editor.commands.setVideoOffline(nodeId, true);
    await flushMicrotasks();

    expect(downloader).toHaveBeenCalledTimes(1);
    const updated = editor.getJSON().content?.find((n) => n.type === 'offlineVideo');
    expect(updated?.attrs).toMatchObject({
      offline: true,
      status: 'ready',
      src: sampleMedia.src,
      poster: sampleMedia.poster,
      sha256: sampleMedia.sha256,
    });

    const html = editor.getHTML();
    expect(html).toContain('<video');
    expect(html).toContain('crossorigin="anonymous"');
    expect(html).toContain('<track');
    expect(html).toContain(`https://video-test.projetoalex.cc/${sampleMedia.src}`);

    // Round-trip HTML -> JSON
    editor.commands.setContent(html);
    const reparsed = editor.getJSON().content?.find((n) => n.type === 'offlineVideo');
    expect(reparsed?.attrs).toMatchObject({
      id: nodeId,
      provider: 'youtube',
      videoId: 'dQw4w9WgXcQ',
      offline: true,
      status: 'ready',
      src: sampleMedia.src,
      tracks: sampleMedia.tracks,
    });

    // Desligar e religar switch não baixa novamente
    editor.commands.setVideoOffline(nodeId, false);
    await flushMicrotasks();
    editor.commands.setVideoOffline(nodeId, true);
    await flushMicrotasks();
    expect(downloader).toHaveBeenCalledTimes(1);
    editor.destroy();
  });

  it('suporta nó vazio (menu "/") + setVideoUrl e ignora no collectOfflineMedia', async () => {
    const { editor, downloader } = createEditor();
    editor.commands.insertContent({
      type: 'offlineVideo',
      attrs: { id: 'empty-1', offline: false, status: 'idle' },
    });
    await flushMicrotasks();

    expect(downloader).not.toHaveBeenCalled();
    expect(editor.commands.setVideoOffline('empty-1', true)).toBe(false);
    expect(collectOfflineMedia(editor.getJSON())).toEqual({
      files: [],
      online: [],
      pending: [],
      isFullyOffline: true,
    });

    expect(editor.commands.setVideoUrl('empty-1', 'https://www.instagram.com/reel/C9abcDEF12x/')).toBe(true);
    const node = editor.getJSON().content?.find((n) => n.type === 'offlineVideo');
    expect(node?.attrs).toMatchObject({
      id: 'empty-1',
      provider: 'instagram',
      videoId: 'C9abcDEF12x',
      offline: false,
      status: 'idle',
    });

    expect(collectOfflineMedia(editor.getJSON())).toEqual({
      files: [],
      online: [{ sourceUrl: 'https://www.instagram.com/reel/C9abcDEF12x/' }],
      pending: [],
      isFullyOffline: false,
    });
    editor.destroy();
  });

  it('aborta download em andamento ao destruir o editor e suporta retryVideoDownload', async () => {
    let capturedSignal: AbortSignal | undefined;
    let shouldFail = true;
    const downloader = vi.fn((_url: string, opts: { signal?: AbortSignal }) => {
      capturedSignal = opts.signal;
      if (shouldFail) {
        return Promise.reject(new Error('Falha simulada'));
      }
      return Promise.resolve(sampleMedia);
    });

    const { editor } = createEditor({ downloader });
    editor.commands.insertVideo({ url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', offline: true });
    await flushMicrotasks();

    const nodeId = editor.getJSON().content?.find((n) => n.type === 'offlineVideo')?.attrs?.id as string;
    expect(editor.getJSON().content?.find((n) => n.type === 'offlineVideo')?.attrs?.status).toBe('error');

    shouldFail = false;
    editor.commands.retryVideoDownload(nodeId);
    await flushMicrotasks();
    expect(editor.getJSON().content?.find((n) => n.type === 'offlineVideo')?.attrs?.status).toBe('ready');

    // Novo download que fica pendente para testar abort no onDestroy
    let pendingSignal: AbortSignal | undefined;
    const slowDownloader = vi.fn(
      (_url: string, opts: { signal?: AbortSignal }) =>
        new Promise<OfflineVideoMedia>((_resolve, reject) => {
          pendingSignal = opts.signal;
          opts.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
        }),
    );
    const { editor: editor2 } = createEditor({ downloader: slowDownloader });
    editor2.commands.insertVideo({ url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', offline: true });
    await flushMicrotasks();
    expect(capturedSignal?.aborted).toBe(false);
    expect(pendingSignal?.aborted).toBe(false);
    editor2.destroy();
    expect(pendingSignal?.aborted).toBe(true);
    editor.destroy();
  });

  it('reconhece HTML legado v0.1 e migra JSON legado com migrateLegacyVideoNodes', () => {
    const { editor } = createEditor();
    editor.commands.setContent(
      '<figure data-type="instagram-video" data-id="leg-1" data-shortcode="C9abcDEF12x" data-source-url="https://www.instagram.com/reel/C9abcDEF12x/" data-status="link"></figure>',
    );
    const fromHtml = editor.getJSON().content?.find((n) => n.type === 'offlineVideo');
    expect(fromHtml?.attrs).toMatchObject({
      id: 'leg-1',
      provider: 'instagram',
      videoId: 'C9abcDEF12x',
      offline: false,
      status: 'idle',
    });

    const migrated = migrateLegacyVideoNodes({
      type: 'doc',
      content: [
        {
          type: 'instagramVideo',
          attrs: { id: 'leg-2', shortcode: 'C9abcDEF12x', status: 'ready', src: 'media/x.mp4' },
        },
      ],
    });
    expect(migrated.content?.[0]).toMatchObject({
      type: 'offlineVideo',
      attrs: {
        id: 'leg-2',
        provider: 'instagram',
        videoId: 'C9abcDEF12x',
        offline: true,
        status: 'ready',
        src: 'media/x.mp4',
      },
    });
    editor.destroy();
  });
});
