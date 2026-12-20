import { fileURLToPath } from 'node:url';
import type { NuxtPage } from 'nuxt/schema';

const {
  ANTHROPIC_API_KEY,
  COMPONENTS_PAGE,
  HOCUSPOCUS_URL,
  MATOMO_APP_ID,
  MATOMO_URL,
  OFFLINE_VIDEO_MEDIA_URL,
  OFFLINE_VIDEO_URL,
  OPEN_AI_KEY,
  STRAPI_URL = 'http://localhost:1337',
  TIPTAP_APP_ID,
  TIPTAP_KEY,
  USE_MOCK,
} = process.env;

export default defineNuxtConfig({
  compatibilityDate: '2025-01-01',
  alias: {
    '@nuxtjs/strapi/dist/runtime/types': fileURLToPath(new URL('./types/strapi-runtime-types.ts', import.meta.url)),
    '@nuxtjs/strapi/dist/runtime/types/v4': fileURLToPath(new URL('./types/strapi-runtime-types.ts', import.meta.url)),
  },
  pages: true,
  ssr: false,
  devtools: { enabled: true },
  app: {
    head: {
      link: [{ rel: 'manifest', href: '/manifest.webmanifest' }],
      meta: [{ name: 'theme-color', content: '#001529' }],
    },
    pageTransition: {
      name: 'page',
      mode: 'out-in',
    },
  },
  css: ['vuetify/lib/styles/main.sass', 'plyr/dist/plyr.css', '@mdi/font/css/materialdesignicons.min.css'],
  postcss: {
    plugins: {
      'tailwindcss/nesting': false,
    },
  },
  vite: {
    css: {
      preprocessorOptions: {
        sass: {
          api: 'modern-compiler',
        },
        scss: {
          api: 'modern-compiler',
        },
      },
    },
    optimizeDeps: {
      exclude: ['editorjs-hyperlink'],
    },
    resolve: {
      alias: {
        'editorjs-hyperlink': fileURLToPath(new URL('./editor-js/plugins/hyperlink/index.js', import.meta.url)),
      },
    },
  },
  build: {
    transpile: ['vue-sonner', 'vuetify'],
  },
  nitro: {
    externals: {
      inline: [/[\\/]node_modules[\\/]nuxt[\\/]dist[\\/]/],
    },
  },
  modules: [
    '@nuxt/image',
    '@nuxt/test-utils/module',
    '@nuxtjs/strapi',
    '@nuxtjs/tailwindcss',
    '@pinia/nuxt',
    'shadcn-nuxt',
    '@vite-pwa/nuxt',
  ],
  pwa: {
    registerType: 'autoUpdate',
    manifest: {
      name: 'Projeto Alex',
      short_name: 'Alex',
      description: 'Plataforma Projeto Alex',
      lang: 'pt-BR',
      theme_color: '#001529',
      background_color: '#001529',
      display: 'standalone',
      scope: '/',
      start_url: '/',
      icons: [
        {
          src: '/pwa-192x192.png',
          sizes: '192x192',
          type: 'image/png',
        },
        {
          src: '/pwa-512x512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'any maskable',
        },
      ],
    },
  },
  testUtils: {},
  pinia: {
    storesDirs: ['./stores/**'],
  },
  image: {
    strapi: {
      baseURL: STRAPI_URL,
    },
  },
  runtimeConfig: {
    anthropicApiKey: ANTHROPIC_API_KEY,
    public: {
      matomoAppId: MATOMO_APP_ID,
      matomoUrl: MATOMO_URL,
      openAiKey: OPEN_AI_KEY,
      showComponentsPage: COMPONENTS_PAGE === 'on',
      strapiUrl: STRAPI_URL,
      tipTapAppId: TIPTAP_APP_ID || 'xk2vdw92',
      tipTapKey: TIPTAP_KEY,
      useMock: USE_MOCK === 'true',
      googleClientId: process.env.GOOGLE_CLIENT_ID ?? '',
      hocuspocusUrl: HOCUSPOCUS_URL,
      offlineVideoUrl: OFFLINE_VIDEO_URL,
      offlineVideoMediaUrl: OFFLINE_VIDEO_MEDIA_URL,
    },
  },
  strapi: {
    url: STRAPI_URL,
    version: 'v4',
    auth: { populate: ['role', 'learningplans', 'favorites'] },
  },
  routeRules: {
    '/**': {
      headers: {
        'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
        'Cross-Origin-Embedder-Policy': 'unsafe-none',
      },
    },
    ...(USE_MOCK ? { '/_/api/**': { proxy: `${STRAPI_URL}/api/**` } } : {}),
  },
  shadcn: {
    prefix: '',
    /**
     * Directory that the component lives in.
     * @default "./components/ui"
     */
    componentDir: './components/ui',
  },
  imports: {
    dirs: ['stores', 'models', 'config', 'models/simple'],
    presets: [
      {
        from: 'vue-i18n',
        imports: ['useI18n'],
      },
      {
        from: 'vue-slicksort',
        imports: ['SlickList', 'SlickItem'],
      },
    ],
  },
  hooks: {
    'pages:extend'(pages) {
      const removePage = (page: NuxtPage, index: number, items: NuxtPage[]) => {
        if (/^-\w|\/-\w/.test(page.path)) items.splice(index, 1);
        page.children?.forEach(removePage);
      };
      pages.forEach(removePage);
    },
  },
});
