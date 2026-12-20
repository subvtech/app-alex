<template>
  <node-view-wrapper
    v-if="hasSource || editable"
    as="figure"
    class="offline-video"
    :class="[
      `offline-video--${attrs.provider ?? 'unknown'}`,
      attrs.offline ? 'is-offline' : 'is-online',
      `is-${attrs.status}`,
      {
        'is-vertical': isVertical,
        'is-selected': selected,
        'is-empty': !hasSource,
      },
    ]"
    data-type="offline-video"
  >
    <!-- ---------- estado sem URL (inserido via menu "/") ---------- -->
    <div v-if="!hasSource" class="offline-video__empty" contenteditable="false" data-drag-handle>
      <div class="offline-video__empty-header">
        <span class="offline-video__provider offline-video__provider--youtube">YouTube</span>
        <span class="offline-video__provider offline-video__provider--instagram">Instagram</span>
        <span class="offline-video__empty-title">{{ t('components.tiptap.offlineVideo.input.title') }}</span>
      </div>
      <div class="offline-video__empty-controls">
        <input
          v-model="urlInput"
          type="url"
          class="offline-video__input"
          :placeholder="t('components.tiptap.offlineVideo.input.placeholder')"
          :aria-label="t('components.tiptap.offlineVideo.input.placeholder')"
          @keydown.enter.prevent.stop="submitUrl()"
          @paste="handleUrlPaste"
        />
        <button type="button" class="offline-video__btn offline-video__btn--primary" @click="submitUrl()">
          {{ t('components.tiptap.offlineVideo.input.submit') }}
        </button>
        <button type="button" class="offline-video__btn" @click="deleteNode()">
          {{ t('components.tiptap.offlineVideo.actions.remove') }}
        </button>
      </div>
      <small v-if="inputError" class="offline-video__input-error" role="alert">
        {{ t('components.tiptap.offlineVideo.input.invalid') }}
      </small>
    </div>

    <!-- ---------- estado com URL ---------- -->
    <template v-else>
      <header class="offline-video__bar" contenteditable="false" data-drag-handle>
        <span class="offline-video__provider" :class="`offline-video__provider--${attrs.provider}`">
          {{ providerLabel }}
        </span>
        <span class="offline-video__heading" :title="attrs.sourceUrl ?? undefined">
          {{ attrs.title ?? attrs.sourceUrl }}
        </span>

        <label v-if="editable && options.allowToggle" class="offline-video__switch" :title="switchTooltip">
          <button
            type="button"
            role="switch"
            :aria-checked="attrs.offline"
            :title="switchTooltip"
            @click="toggleOffline"
          >
            <span aria-hidden="true" class="offline-video__switch-thumb" />
          </button>
          <span>{{ t('components.tiptap.offlineVideo.switchLabel') }}</span>
        </label>
        <span v-else class="offline-video__mode" :class="{ 'is-local': showLocal }">
          {{
            showLocal
              ? t('components.tiptap.offlineVideo.mode.offline')
              : t('components.tiptap.offlineVideo.mode.online')
          }}
        </span>
      </header>

      <!-- modo online: player incorporado -->
      <template v-if="!attrs.offline">
        <div v-if="embedUrl" class="offline-video__frame">
          <iframe
            :src="embedUrl"
            :title="attrs.title ?? t('components.tiptap.offlineVideo.iframeTitle', { provider: providerLabel })"
            loading="lazy"
            allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowfullscreen
            referrerpolicy="strict-origin-when-cross-origin"
          />
        </div>
        <div v-else class="offline-video__panel">
          {{ t('components.tiptap.offlineVideo.invalidLink') }}
        </div>
      </template>

      <!-- modo offline: baixando / idle -->
      <div
        v-else-if="attrs.status === 'downloading' || attrs.status === 'idle'"
        class="offline-video__panel"
        role="status"
        aria-live="polite"
      >
        <div class="offline-video__body">
          <strong>{{ t('components.tiptap.offlineVideo.downloading.title') }}</strong>
          <div class="offline-video__progress" aria-hidden="true">
            <div
              :class="{ 'is-indeterminate': progress === null }"
              :style="progress === null ? undefined : { width: `${Math.max(2, progress)}%` }"
            />
          </div>
          <small>
            {{ progress === null ? t('components.tiptap.offlineVideo.downloading.preparing') : `${progress}%` }}
          </small>
        </div>
        <div v-if="editable" class="offline-video__actions">
          <button type="button" class="offline-video__btn" @click="useOnline">
            {{ t('components.tiptap.offlineVideo.actions.useOnline') }}
          </button>
          <button type="button" class="offline-video__btn" @click="deleteNode()">
            {{ t('components.tiptap.offlineVideo.actions.remove') }}
          </button>
        </div>
      </div>

      <!-- modo offline: erro -->
      <div v-else-if="attrs.status === 'error'" class="offline-video__panel offline-video__panel--error" role="alert">
        <div class="offline-video__body">
          <strong>{{ t('components.tiptap.offlineVideo.error.title') }}</strong>
          <small>{{ attrs.error }}</small>
        </div>
        <div v-if="editable" class="offline-video__actions">
          <button type="button" class="offline-video__btn" @click="retryDownload">
            {{ t('components.tiptap.offlineVideo.actions.retry') }}
          </button>
          <button type="button" class="offline-video__btn" @click="useOnline">
            {{ t('components.tiptap.offlineVideo.actions.useOnline') }}
          </button>
          <button type="button" class="offline-video__btn" @click="deleteNode()">
            {{ t('components.tiptap.offlineVideo.actions.remove') }}
          </button>
        </div>
      </div>

      <!-- modo offline: pronto -->
      <video
        v-else-if="showLocal"
        :src="resolveUrl(attrs.src!)"
        :poster="attrs.poster ? resolveUrl(attrs.poster) : undefined"
        :width="attrs.width ?? undefined"
        :height="attrs.height ?? undefined"
        :crossorigin="attrs.tracks?.length ? 'anonymous' : undefined"
        controls
        preload="metadata"
        playsinline
      >
        <track
          v-for="(track, index) in attrs.tracks"
          :key="track.src"
          kind="subtitles"
          :src="resolveUrl(track.src)"
          :srclang="track.lang"
          :label="track.label"
          :default="index === 0 && !track.auto"
        />
      </video>

      <figcaption v-if="showCaption" contenteditable="false">
        <span
          v-if="showLocal"
          class="offline-video__badge"
          :title="attrs.sha256 ? `SHA-256 ${attrs.sha256}` : undefined"
        >
          {{ localBadgeText }}
        </span>
        <span v-else-if="!attrs.offline" class="offline-video__badge offline-video__badge--online">
          {{ t('components.tiptap.offlineVideo.badge.online') }}
        </span>
        <strong v-if="attrs.author">
          {{ attrs.provider === 'instagram' ? `@${attrs.author}` : attrs.author }}
        </strong>
        <span v-if="attrs.caption" class="offline-video__text">{{ attrs.caption }}</span>
        <a
          v-if="options.showSourceLink && attrs.sourceUrl"
          :href="attrs.sourceUrl"
          target="_blank"
          rel="noopener noreferrer"
        >
          {{ t('components.tiptap.offlineVideo.viewSource', { provider: providerLabel }) }}
        </a>
      </figcaption>
    </template>
  </node-view-wrapper>
</template>

<script setup lang="ts">
import { nodeViewProps, NodeViewWrapper } from '@tiptap/vue-3';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import {
  embedUrlFor,
  newOfflineVideoId,
  type OfflineVideoAttrs,
  type OfflineVideoOptions,
  type OfflineVideoStorage,
} from './Extension';
import { parseVideoUrl, PROVIDER_LABEL } from './video-url';

const props = defineProps(nodeViewProps);
const { t } = useI18n();

const attrs = computed(() => props.node.attrs as OfflineVideoAttrs);
const options = computed(() => props.extension.options as OfflineVideoOptions);
const storage = computed(() => props.extension.storage as OfflineVideoStorage);

const nodeId = computed(() => attrs.value.id ?? '');
const hasSource = computed(() => Boolean(attrs.value.sourceUrl));
const editable = computed(() => (options.value.readOnly ? !options.value.readOnly() : props.editor.isEditable));

const providerLabel = computed(() =>
  attrs.value.provider ? PROVIDER_LABEL[attrs.value.provider] : t('components.tiptap.offlineVideo.defaultProvider'),
);
const embedUrl = computed(() => embedUrlFor(attrs.value));
const isVertical = computed(
  () =>
    attrs.value.provider === 'instagram' ||
    Boolean(attrs.value.width && attrs.value.height && attrs.value.height > attrs.value.width),
);
const showLocal = computed(() => Boolean(attrs.value.offline && attrs.value.status === 'ready' && attrs.value.src));
const showCaption = computed(() =>
  Boolean(
    attrs.value.author ||
      attrs.value.caption ||
      options.value.showSourceLink ||
      showLocal.value ||
      !attrs.value.offline,
  ),
);

const switchTooltip = computed(() =>
  attrs.value.offline
    ? t('components.tiptap.offlineVideo.switchTooltip.on')
    : t('components.tiptap.offlineVideo.switchTooltip.off'),
);

const formatBytes = (bytes: number | null) => {
  if (!bytes) return null;
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB` : `${Math.ceil(bytes / 1024)} KB`;
};

const formatDuration = (seconds: number | null) => {
  if (!seconds) return null;
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
};

const localBadgeText = computed(() => {
  const parts = [t('components.tiptap.offlineVideo.mode.offline')];
  const fileInfo = [formatBytes(attrs.value.size), formatDuration(attrs.value.duration)].filter(Boolean).join(' · ');
  if (fileInfo) parts.push(fileInfo);
  const trackCount = attrs.value.tracks?.length ?? 0;
  if (trackCount > 0) {
    parts.push(
      trackCount === 1
        ? t('components.tiptap.offlineVideo.badge.subtitleOne')
        : t('components.tiptap.offlineVideo.badge.subtitleMany', { count: trackCount }),
    );
  }
  return parts.join(' · ');
});

const resolveUrl = (path: string) => options.value.resolveMediaUrl(path);

// ---------- progresso reativo fora do Yjs ----------

const progress = ref<number | null>(null);
const syncProgress = () => {
  progress.value = nodeId.value ? storage.value.progress.get(nodeId.value) ?? null : null;
};

watch(nodeId, syncProgress, { immediate: true });

onMounted(() => {
  storage.value.listeners.add(syncProgress);
  syncProgress();
});

onBeforeUnmount(() => {
  storage.value.listeners.delete(syncProgress);
});

// ---------- ações ----------

const urlInput = ref('');
const inputError = ref(false);

const ensureId = () => {
  if (attrs.value.id) return attrs.value.id;
  const generated = newOfflineVideoId();
  props.updateAttributes({ id: generated });
  return generated;
};

const submitUrl = (candidate?: string) => {
  const raw = (candidate ?? urlInput.value).trim();
  if (!raw) {
    inputError.value = true;
    return;
  }
  const parsed = parseVideoUrl(raw);
  if (!parsed || !options.value.providers.includes(parsed.provider)) {
    inputError.value = true;
    return;
  }
  inputError.value = false;
  const id = ensureId();
  const applied = props.editor.commands.setVideoUrl(id, raw);
  if (!applied) {
    // Fallback caso o nó ainda não tenha propagado o id no estado na mesma tick
    const isOffline = options.value.allowToggle ? options.value.offlineByDefault : options.value.offlineByDefault;
    props.updateAttributes({
      id,
      provider: parsed.provider,
      videoId: parsed.videoId,
      sourceUrl: parsed.canonicalUrl,
      start: parsed.start,
      offline: isOffline,
      status: isOffline ? 'downloading' : 'idle',
      error: null,
    });
  }
};

const handleUrlPaste = (event: ClipboardEvent) => {
  const pasted = event.clipboardData?.getData('text/plain')?.trim();
  if (pasted && parseVideoUrl(pasted)) {
    event.preventDefault();
    urlInput.value = pasted;
    submitUrl(pasted);
  }
};

const toggleOffline = () => {
  if (!nodeId.value) return;
  props.editor.chain().setVideoOffline(nodeId.value, !attrs.value.offline).run();
};

const retryDownload = () => {
  if (!nodeId.value) return;
  props.editor.chain().retryVideoDownload(nodeId.value).run();
};

const useOnline = () => {
  if (!nodeId.value) return;
  props.editor.chain().setVideoOffline(nodeId.value, false).run();
};
</script>

<style src="./offline-video.css"></style>
