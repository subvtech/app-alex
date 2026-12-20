import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';

import ptOfflineVideo from '../../../../assets/locales/pt/components/tiptap/offlineVideo.json';
import OfflineVideoView from '../../../../components/TipTap/custom-plugins/offline-video/OfflineVideoView.vue';

const i18n = createI18n({
  locale: 'pt',
  legacy: false,
  missingWarn: false,
  globalInjection: true,
  messages: {
    pt: {
      components: {
        tiptap: {
          offlineVideo: ptOfflineVideo,
        },
      },
    },
  },
});

function mountView(attrsOverrides: Record<string, unknown> = {}, optionsOverrides: Record<string, unknown> = {}) {
  const setVideoUrl = vi.fn(() => true);
  const setVideoOffline = vi.fn(() => true);
  const retryVideoDownload = vi.fn(() => true);
  const chainMock = {
    setVideoOffline: (...args: unknown[]) => {
      setVideoOffline(...args);
      return { run: () => true };
    },
    retryVideoDownload: (...args: unknown[]) => {
      retryVideoDownload(...args);
      return { run: () => true };
    },
  };
  const storage = {
    inFlight: new Map(),
    results: new Map(),
    progress: new Map([['vid-1', 42]]),
    listeners: new Set<() => void>(),
  };

  const wrapper = mount(OfflineVideoView, {
    props: {
      editor: {
        isEditable: true,
        commands: { setVideoUrl },
        chain: () => chainMock,
      } as any,
      node: {
        attrs: {
          id: 'vid-1',
          provider: null,
          videoId: null,
          sourceUrl: null,
          start: null,
          offline: false,
          status: 'idle',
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
          ...attrsOverrides,
        },
      } as any,
      decorations: [] as any,
      selected: false,
      extension: {
        options: {
          offlineByDefault: false,
          allowToggle: true,
          providers: ['youtube', 'instagram'],
          showSourceLink: true,
          resolveMediaUrl: (p: string) => `https://video-test.projetoalex.cc/${p}`,
          ...optionsOverrides,
        },
        storage,
      } as any,
      getPos: () => 0,
      updateAttributes: vi.fn(),
      deleteNode: vi.fn(),
      HTMLAttributes: {},
    } as any,
    global: {
      plugins: [i18n],
      stubs: {
        'node-view-wrapper': { template: '<figure><slot /></figure>' },
      },
    },
  });

  return { wrapper, setVideoUrl, setVideoOffline, retryVideoDownload, storage };
}

describe('OfflineVideoView.vue', () => {
  it('exibe input inline quando sem URL e valida/envia link do YouTube', async () => {
    const { wrapper, setVideoUrl } = mountView();
    const input = wrapper.find('input.offline-video__input');
    expect(input.exists()).toBe(true);

    await input.setValue('https://vimeo.com/123456');
    await wrapper.find('button.offline-video__btn--primary').trigger('click');
    expect(wrapper.find('.offline-video__input-error').exists()).toBe(true);
    expect(setVideoUrl).not.toHaveBeenCalled();

    await input.setValue('https://youtu.be/dQw4w9WgXcQ');
    await wrapper.find('button.offline-video__btn--primary').trigger('click');
    expect(setVideoUrl).toHaveBeenCalledWith('vid-1', 'https://youtu.be/dQw4w9WgXcQ');
  });

  it('exibe iframe online e alterna switch Guardar offline', async () => {
    const { wrapper, setVideoOffline } = mountView({
      provider: 'youtube',
      videoId: 'dQw4w9WgXcQ',
      sourceUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      offline: false,
      status: 'idle',
    });

    const iframe = wrapper.find('iframe');
    expect(iframe.exists()).toBe(true);
    expect(iframe.attributes('src')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');

    const switchBtn = wrapper.find('button[role="switch"]');
    expect(switchBtn.attributes('aria-checked')).toBe('false');
    await switchBtn.trigger('click');
    expect(setVideoOffline).toHaveBeenCalledWith('vid-1', true);
  });

  it('exibe progresso quando baixando', () => {
    const { wrapper } = mountView({
      provider: 'youtube',
      videoId: 'dQw4w9WgXcQ',
      sourceUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      offline: true,
      status: 'downloading',
    });

    expect(wrapper.text()).toContain('42%');
  });

  it('exibe erro e aciona retryDownload', async () => {
    const { wrapper, retryVideoDownload } = mountView({
      provider: 'youtube',
      videoId: 'dQw4w9WgXcQ',
      sourceUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      offline: true,
      status: 'error',
      error: 'Erro de rede',
    });

    expect(wrapper.text()).toContain('Erro de rede');
    await wrapper.findAll('.offline-video__actions button')[0].trigger('click');
    expect(retryVideoDownload).toHaveBeenCalledWith('vid-1');
  });

  it('exibe <video> local com <track> e esconde switch em modo leitura', () => {
    const { wrapper } = mountView(
      {
        provider: 'youtube',
        videoId: 'dQw4w9WgXcQ',
        sourceUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        offline: true,
        status: 'ready',
        src: 'media/abc.mp4',
        poster: 'media/abc.jpg',
        tracks: [{ src: 'media/abc.pt.vtt', lang: 'pt', label: 'Português', auto: false }],
        size: 1024 * 1024 * 2,
        duration: 95,
        author: 'Canal NEES',
      },
      { readOnly: () => true },
    );

    expect(wrapper.find('button[role="switch"]').exists()).toBe(false);
    const video = wrapper.find('video');
    expect(video.exists()).toBe(true);
    expect(video.attributes('src')).toBe('https://video-test.projetoalex.cc/media/abc.mp4');
    expect(video.attributes('crossorigin')).toBe('anonymous');
    expect(wrapper.find('track').attributes('src')).toBe('https://video-test.projetoalex.cc/media/abc.pt.vtt');
    expect(wrapper.text()).toContain('1 legenda');
  });
});
