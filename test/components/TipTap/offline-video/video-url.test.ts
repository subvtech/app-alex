import { describe, expect, it } from 'vitest';
import {
  buildVideoUrls,
  isSupportedVideoUrl,
  parseVideoUrl,
} from '../../../../components/TipTap/custom-plugins/offline-video/video-url';

describe('parseVideoUrl — YouTube', () => {
  it.each([
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'video', null],
    ['https://youtube.com/watch?v=dQw4w9WgXcQ&list=PL123&index=2', 'video', null],
    ['https://m.youtube.com/watch?v=dQw4w9WgXcQ&t=90', 'video', 90],
    ['https://youtu.be/dQw4w9WgXcQ?t=1m30s', 'video', 90],
    ['youtu.be/dQw4w9WgXcQ', 'video', null],
    ['https://www.youtube.com/shorts/dQw4w9WgXcQ', 'short', null],
    ['https://www.youtube.com/embed/dQw4w9WgXcQ?start=42', 'video', 42],
    ['https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', 'video', null],
    ['https://www.youtube.com/live/dQw4w9WgXcQ?si=abc', 'video', null],
    ['https://music.youtube.com/watch?v=dQw4w9WgXcQ', 'video', null],
  ])('aceita %s', (input, kind, start) => {
    const r = parseVideoUrl(input)!;
    expect(r.provider).toBe('youtube');
    expect(r.videoId).toBe('dQw4w9WgXcQ');
    expect(r.kind).toBe(kind);
    expect(r.start).toBe(start);
    expect(r.canonicalUrl).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(r.embedUrl).toBe(`https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ${start ? `?start=${start}` : ''}`);
    expect(isSupportedVideoUrl(input)).toBe(true);
  });

  it.each([
    'https://www.youtube.com/watch?v=curto',
    'https://www.youtube.com/watch?v=-abcdefghij',
    'https://www.youtube.com/@canal',
    'https://www.youtube.com/playlist?list=PL123',
    'https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ',
    'https://evil.com/watch?v=dQw4w9WgXcQ',
    'https://youtu.be/dQw4w9WgXcQ/extra',
    'https://vimeo.com/123456789',
  ])('rejeita %s', (input) => {
    expect(parseVideoUrl(input)).toBeNull();
    expect(isSupportedVideoUrl(input)).toBe(false);
  });
});

describe('parseVideoUrl — Instagram', () => {
  it.each([
    ['https://www.instagram.com/reel/C9abcDEF12x/', 'reel'],
    ['https://www.instagram.com/reels/C9abcDEF12x/?igsh=MWx2', 'reel'],
    ['https://instagram.com/p/C9abcDEF12x/', 'p'],
    ['instagram.com/tv/C9abcDEF12x', 'tv'],
    ['https://www.instagram.com/nees.ufal/reel/C9abcDEF12x/', 'reel'],
  ])('aceita %s', (input, kind) => {
    const r = parseVideoUrl(input)!;
    expect(r.provider).toBe('instagram');
    expect(r.videoId).toBe('C9abcDEF12x');
    expect(r.kind).toBe(kind);
    expect(r.canonicalUrl).toBe(`https://www.instagram.com/${kind}/C9abcDEF12x/`);
    expect(r.embedUrl).toBe('https://www.instagram.com/p/C9abcDEF12x/embed/');
  });

  it.each([
    'https://www.instagram.com/nees.ufal/',
    'https://instagram.com.evil.com/reel/C9abcDEF12x/',
    'https://user:pw@instagram.com/reel/C9abcDEF12x/',
    'https://www.instagram.com/reel/--exec/',
    'texto com https://www.instagram.com/reel/C9abcDEF12x/ no meio',
    '',
  ])('rejeita %s', (input) => expect(parseVideoUrl(input)).toBeNull());

  it('reconstrói URLs com buildVideoUrls', () => {
    expect(buildVideoUrls('youtube', 'dQw4w9WgXcQ', 45)?.embedUrl).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=45',
    );
    expect(buildVideoUrls('instagram', 'C9abcDEF12x')?.embedUrl).toBe('https://www.instagram.com/p/C9abcDEF12x/embed/');
  });
});
