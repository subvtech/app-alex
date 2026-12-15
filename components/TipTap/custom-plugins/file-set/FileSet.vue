<template>
  <node-view-wrapper class="file-set">
    <div
      id="fileset-block"
      class="d-flex flex-wrap ga-2 my-2 drop-area"
      :data-active="fileDrop && !readOnly"
      @dragenter.prevent="
        if (!readOnly) {
          fileDrop = true;
        }
      "
      @dragover.prevent="
        if (!readOnly) {
          fileDrop = true;
        }
      "
      @dragleave.prevent="
        if (!readOnly) {
          fileDrop = false;
        }
      "
      @drop.prevent="
        if (!readOnly) {
          addFileFromDrop($event);
        }
      "
    >
      <v-btn
        v-if="!readOnly"
        class="fileInput d-flex align-center justify-center px-6 py-3 rounded-lg text-body-2 text-gray-800 width-60 h-62 elevation-0 bg-transparent"
        :loading="isLoading"
        @click="fileInputRef.click()"
      >
        <v-icon class="mr-3" icon="mdi-plus"></v-icon>
        {{ t('components.editorjs.fileSet.addFile') }}
        <input
          ref="fileInputRef"
          type="file"
          multiple
          class="d-none"
          @change="
            (event) => {
              const files = (event.target as HTMLInputElement).files;
              if (files) {
                addFile(files);
              }
            }
          "
        />
      </v-btn>
      <template v-for="file in filesArray" :key="file.title">
        <div v-if="hasPreview(file)" class="file-entry--preview">
          <audio-player v-if="isAudioFile(file)" :src="resolveFileUrl(file.url)" @error="failedPreviews.push(file.id)">
            <template #actions>
              <v-btn
                :loading="isDownloading.includes(file.id)"
                variant="text"
                size="small"
                icon="mdi-cloud-download-outline"
                :aria-label="$t('components.learningPlan.link.download')"
                :title="$t('components.learningPlan.link.download')"
                @click="downloadFile(file.url, file.title, file.id)"
              >
              </v-btn>
              <v-btn
                v-if="!readOnly"
                color="error-0"
                variant="text"
                icon="mdi-trash-can-outline"
                size="small"
                :aria-label="t('components.editorjs.fileSet.remove')"
                :title="t('components.editorjs.fileSet.remove')"
                @click="() => deleteFile(file)"
              >
              </v-btn>
            </template>
          </audio-player>
          <div
            v-else
            class="file-preview position-relative rounded-lg"
            :class="{
              'file-preview--pending': getPreviewType(file.extension) === 'video' && !checkedVideos.includes(file.id),
            }"
          >
            <img
              v-if="getPreviewType(file.extension) === 'image'"
              class="file-preview__image cursor-zoom-in"
              :src="resolveFileUrl(file.url)"
              :alt="file.title"
              loading="lazy"
              @click="openImageViewer(file)"
              @error="failedPreviews.push(file.id)"
            />
            <template v-else>
              <video
                v-if="!checkedVideos.includes(file.id)"
                class="d-none"
                :src="resolveFileUrl(file.url)"
                preload="metadata"
                muted
                @loadedmetadata="checkVideoTrack($event, file.id)"
                @error="failedPreviews.push(file.id)"
              ></video>
              <video-player v-else class="videoFile" :options="videoPlayerOptions(file)" custom-classes="video-fluid" />
            </template>
            <div class="file-preview__actions d-flex ga-1 rounded-lg pa-1">
              <v-btn
                :loading="isDownloading.includes(file.id)"
                variant="text"
                size="small"
                icon="mdi-cloud-download-outline"
                :aria-label="$t('components.learningPlan.link.download')"
                :title="$t('components.learningPlan.link.download')"
                @click="downloadFile(file.url, file.title, file.id)"
              >
              </v-btn>
              <v-btn
                v-if="!readOnly"
                color="error-0"
                variant="text"
                icon="mdi-trash-can-outline"
                size="small"
                :aria-label="t('components.editorjs.fileSet.remove')"
                :title="t('components.editorjs.fileSet.remove')"
                @click="() => deleteFile(file)"
              >
              </v-btn>
            </div>
          </div>
        </div>
        <div
          v-else
          class="fileItem d-flex rounded-lg text-body-2 text-gray-800 width-60 h-62"
          :class="{ 'fileItem--clickable': canOpenInModal(file) }"
          :role="canOpenInModal(file) ? 'button' : undefined"
          :tabindex="canOpenInModal(file) ? 0 : undefined"
          :title="canOpenInModal(file) ? t('components.editorjs.fileSet.open') : undefined"
          @click="openPreview(file)"
          @keydown.enter="openPreview(file)"
        >
          <v-img
            v-if="setFileBackground(file.extension) === 'img'"
            class="min-w-16 file-border"
            cover
            :src="file.url"
          ></v-img>
          <div
            v-else
            class="min-w-16 file-border d-flex justify-center align-center"
            :class="`bg-${setFileBackground(file.extension)}`"
          >
            <span class="text-body-2 text-uppercase">{{ file.extension }}</span>
          </div>
          <div class="file-content d-flex ga-3 pa-3">
            <div class="file-text d-flex flex-column min-w-0">
              <span class="text-body-2 text-gray-900 ellipsis lines-1">{{ file.title }}</span>
              <span class="text-body-5 text-gray-500">{{ formatFileSize(file.size) }}</span>
            </div>
            <div class="file-actions d-flex justify-center align-center" @click.stop @keydown.enter.stop>
              <v-btn
                :loading="isDownloading.includes(file.id)"
                variant="text"
                size="small"
                icon="mdi-cloud-download-outline"
                :aria-label="$t('components.learningPlan.link.download')"
                :title="$t('components.learningPlan.link.download')"
                @click="downloadFile(file.url, file.title, file.id)"
              >
              </v-btn>
              <v-btn
                v-if="!readOnly"
                color="error-0"
                variant="text"
                icon="mdi-trash-can-outline"
                size="small"
                @click="() => deleteFile(file)"
              >
              </v-btn>
            </div>
          </div>
        </div>
      </template>
    </div>
    <alex-custom-dialog
      v-model="previewDialog"
      :title="previewFile?.title"
      :max-width="submissionEvaluation ? 1600 : 1080"
      body-classes="pa-0 bg-white"
      maximizable
      no-footer
    >
      <div v-if="previewFile" class="d-flex ga-4" :class="{ 'pa-4': submissionEvaluation }">
        <template v-if="getPreviewType(previewFile.extension) === 'html'">
          <div v-if="htmlLoading" class="file-modal__frame d-flex align-center justify-center">
            <v-progress-circular indeterminate color="accent" />
          </div>
          <iframe
            v-else
            class="file-modal__frame"
            :srcdoc="htmlContent"
            :title="previewFile.title"
            sandbox="allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals"
          ></iframe>
        </template>
        <iframe
          v-else
          class="file-modal__frame"
          :src="resolveFileUrl(previewFile.url)"
          :title="previewFile.title"
        ></iframe>
        <alex-learningplan-task-submission-evaluation-panel
          v-if="submissionEvaluation?.evaluation.value"
          class="file-modal__evaluation"
          :context="submissionEvaluation"
        />
      </div>
    </alex-custom-dialog>
    <alex-media-image-viewer v-model="imageViewer" :src="imageViewerFile?.src" :alt="imageViewerFile?.title" />
  </node-view-wrapper>
</template>

<script setup lang="ts">
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/vue-3';
import VideoPlayer from '../VideoJS.vue';
import AudioPlayer from './AudioPlayer.vue';
const { setMessage } = useMessageStore();
const { t } = useI18n();
const config = useRuntimeConfig();
const fileInputRef = ref();
const isLoading = ref(false);
const fileDrop = ref(false);
type FileType = {
  title: string;
  extension: string;
  size: number;
  id: string;
  url: string;
};

const props = defineProps({
  node: {
    type: Object as PropType<NodeViewProps['node']>,
    required: true,
  },
  extension: {
    type: Object as PropType<NodeViewProps['extension']>,
    required: true,
  },
  updateAttributes: {
    type: Function as PropType<NodeViewProps['updateAttributes']>,
    default: () => {},
  },
});

const readOnly = computed(() => props.extension.options.readOnly());
const submissionEvaluation = props.extension.options.submissionEvaluation();

const filesArray = ref<FileType[]>(
  Array.isArray(props.node.attrs.files) ? [...(props.node.attrs.files as FileType[])] : [],
);

watch(
  () => props.node.attrs.files,
  (newValue) => {
    if (Array.isArray(newValue)) {
      filesArray.value = [...(newValue as FileType[])];
    }
  },
);

const isDownloading = ref<string[]>([]);

// onBeforeMount(() => {
//   if (!Array.isArray(props.files) && props.files.dropFiles) {
//     addFile(props.files.dropFiles);
//   }
// });

const formatFileSize = (size: number) => {
  size = size * 1000;
  if (size < 1024) {
    return `${size.toFixed(2)} B`;
  } else if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(2)} KB`;
  } else {
    return `${(size / (1024 * 1024)).toFixed(2)} MB`;
  }
};

const fileBackground: { [key: string]: string } = {
  pdf: 'error-0',
  doc: 'blue-darken-3',
  docx: 'blue-darken-3',
  txt: 'blue-darken-3',
  rtf: 'blue-darken-3',
  odt: 'blue-darken-3',
  xls: 'green',
  xlsx: 'green',
  csv: 'green',
  ppt: 'orange-darken-1',
  pptx: 'orange-darken-1',
  key: 'orange-darken-1',
  jpg: 'img',
  jpeg: 'img',
  png: 'img',
  gif: 'img',
  bmp: 'img',
  svg: 'img',
  mp4: 'pink',
  avi: 'pink',
  mov: 'pink',
  wmv: 'pink',
  mp3: 'brown',
  wav: 'brown',
  flac: 'brown',
  aac: 'brown',
  zip: 'deep-purple-darken-1',
  rar: 'deep-purple-darken-1',
  '7z': 'deep-purple-darken-1',
  exe: 'black',
  app: 'black',
  html: 'deep-orange',
  htm: 'deep-orange',
  css: 'light-blue-lighten-3',
  js: 'amber-lighten-1',
  py: 'blue-lighten-1',
  java: 'orange-darken-3',
  cpp: 'light-blue-darken-4',
  cs: 'deep-purple-darken-3',
  c: 'light-blue-darken-4',
  php: 'indigo-lighten-3',
};

const setFileBackground = (extension: string) => {
  return fileBackground[extension.toLocaleLowerCase()] || 'gray-blue';
};

type PreviewType = 'pdf' | 'html' | 'image' | 'video' | 'audio';

const previewTypes: { [key: string]: PreviewType } = {
  pdf: 'pdf',
  html: 'html',
  htm: 'html',
  jpg: 'image',
  jpeg: 'image',
  png: 'image',
  gif: 'image',
  bmp: 'image',
  svg: 'image',
  webp: 'image',
  mp4: 'video',
  webm: 'video',
  ogv: 'video',
  mov: 'video',
  mp3: 'audio',
  wav: 'audio',
  ogg: 'audio',
  oga: 'audio',
  aac: 'audio',
  m4a: 'audio',
  flac: 'audio',
};

const getPreviewType = (extension: string): PreviewType | undefined => {
  return previewTypes[extension?.toLocaleLowerCase()];
};

const failedPreviews = ref<string[]>([]);
const checkedVideos = ref<string[]>([]);
const audioOnlyVideos = ref<string[]>([]);

const modalPreviewTypes: PreviewType[] = ['pdf', 'html'];

const canOpenInModal = (file: FileType) => {
  const previewType = getPreviewType(file.extension);
  return !!previewType && modalPreviewTypes.includes(previewType);
};

const hasPreview = (file: FileType) =>
  !!getPreviewType(file.extension) && !canOpenInModal(file) && !failedPreviews.value.includes(file.id);

const isAudioFile = (file: FileType) =>
  getPreviewType(file.extension) === 'audio' || audioOnlyVideos.value.includes(file.id);

const checkVideoTrack = (event: Event, id: string) => {
  const video = event.target as HTMLVideoElement;
  if (!video.videoWidth && !video.videoHeight) {
    audioOnlyVideos.value.push(id);
  }
  checkedVideos.value.push(id);
};

const previewDialog = ref(false);
const previewFile = ref<FileType | null>(null);

const htmlContent = ref('');
const htmlLoading = ref(false);

const htmlAnchorScript = `<script>
document.addEventListener('click', function (event) {
  var link = event.target instanceof Element ? event.target.closest('a[href^="#"]') : null;
  if (!link) return;
  event.preventDefault();
  var id = decodeURIComponent(link.getAttribute('href').slice(1));
  if (!id) return window.scrollTo({ top: 0, behavior: 'smooth' });
  var target = document.getElementById(id) || document.getElementsByName(id)[0];
  if (target) target.scrollIntoView({ behavior: 'smooth' });
});
</${'script'}>`;

const loadHtmlContent = async (file: FileType) => {
  htmlContent.value = '';
  htmlLoading.value = true;
  try {
    const response = await fetch(resolveFileUrl(file.url));
    if (!response.ok) {
      throw new Error(`File preview failed with status ${response.status}`);
    }
    const content = await response.text();
    if (previewFile.value?.id === file.id) {
      htmlContent.value = `${content}${htmlAnchorScript}`;
    }
  } catch {
    if (previewFile.value?.id === file.id) {
      previewDialog.value = false;
      setMessage(t('components.editorjs.fileSet.error.preview'), 'error', true);
    }
  } finally {
    if (previewFile.value?.id === file.id) {
      htmlLoading.value = false;
    }
  }
};

const openPreview = (file: FileType) => {
  if (!canOpenInModal(file)) return;
  previewFile.value = file;
  previewDialog.value = true;
  if (getPreviewType(file.extension) === 'html') {
    loadHtmlContent(file);
  }
};

const imageViewer = ref(false);
const imageViewerFile = ref<{ src: string; title: string } | null>(null);

const openImageViewer = (file: FileType) => {
  imageViewerFile.value = { src: resolveFileUrl(file.url), title: file.title };
  imageViewer.value = true;
};

const videoMimeTypes: { [key: string]: string } = {
  webm: 'video/webm',
  ogv: 'video/ogg',
};

const videoPlayerOptions = (file: FileType) => ({
  controls: true,
  fluid: true,
  playbackRates: [0.5, 1, 1.5, 2],
  sources: [
    {
      src: resolveFileUrl(file.url),
      type: videoMimeTypes[file.extension?.toLocaleLowerCase()] || 'video/mp4',
    },
  ],
});

const resolveFileUrl = (url: string) => {
  if (url.startsWith('/')) {
    return new URL(url, config.public.strapiUrl).toString();
  }
  if (!url.startsWith('http')) {
    return `https://${url}`;
  }
  return url;
};

const downloadFile = async (url: string, title: string, id: string) => {
  isDownloading.value.push(id);
  try {
    const downloadUrl = resolveFileUrl(url);
    const response = await fetch(downloadUrl);
    if (!response.ok) {
      throw new Error(`File download failed with status ${response.status}`);
    }

    const objectUrl = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = title;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  } catch {
    setMessage(t('components.editorjs.fileSet.error.download'), 'error', true);
  } finally {
    const downloadingIndex = isDownloading.value.indexOf(id);
    if (downloadingIndex !== -1) {
      isDownloading.value.splice(downloadingIndex, 1);
    }
  }
};

const addFileFromDrop = (event: DragEvent) => {
  event.preventDefault();
  fileDrop.value = false;
  const dropFiles = event.dataTransfer?.files;
  if (dropFiles) {
    addFile(dropFiles);
  }
};

const addFile = async (files: FileList) => {
  const addFiles = Array.from(files);
  isLoading.value = true;
  for (let i = 0; i < addFiles.length; i++) {
    const file = addFiles[i];
    if (file.size > 200 * 1024 * 1024) {
      setMessage(
        t('components.editorjs.fileSet.error.maxFileSize', {
          maxFilesize: '200MB',
          filename: file.name,
        }),
        'error',
        true,
      );
      addFiles.splice(i, 1);
      if (!addFiles.length) {
        isLoading.value = false;
        return;
      }
    }
  }
  const res = await props.extension.options.uploadFiles(addFiles);
  if (res.success) {
    filesArray.value.push(...res.files);
    props.updateAttributes({
      files: filesArray.value,
    });
  } else {
    setMessage(t('components.editorjs.fileSet.error.addFile'), 'error', true);
  }
  isLoading.value = false;
};

const deleteFile = (file: FileType) => {
  props.extension.options.handleDeletedFiles(file.id);
  const index = filesArray.value.findIndex((f) => f.id === file.id);
  filesArray.value.splice(index, 1);
  props.updateAttributes({
    files: filesArray.value,
  });
};
</script>

<style scoped>
.fileInput {
  border: 2px dashed var(--Cinza-Cinza-200, #d2d6da);
  &:hover {
    border: 2px dashed var(--Cinza-Cinza-300, #b9bfc6);
  }
}

.fileItem {
  border: 1px solid var(--Cinza-Cinza-100, #ebedef);
  &:hover {
    border: 1px solid var(--Cinza-Cinza-300, #b9bfc6);
  }
}

.fileItem--clickable {
  cursor: pointer;
}

.file-border {
  border-radius: 7px 0 0 7px;
}

.h-62 {
  height: 62px;
}

.file-content {
  flex: 1 1 auto;
  min-width: 0;
}

.file-text {
  flex: 1 1 auto;
  min-width: 0;
}

.file-actions {
  flex-shrink: 0;
  column-gap: 4px;
}

.file-entry--preview {
  flex-basis: 100%;
}

.file-preview {
  border: 1px solid var(--Cinza-Cinza-100, #ebedef);
  overflow: hidden;
}

.file-preview--pending {
  height: 0;
  border: 0;
  visibility: hidden;
}

.file-preview__actions {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 2;
  background-color: rgba(255, 255, 255, 0.9);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.15);
}

.file-modal__frame {
  display: block;
  flex: 1 1 auto;
  min-width: 0;
  height: min(80vh, 900px);
  border: 0;
}

.file-modal__evaluation {
  max-height: min(80vh, 900px);
}

.file-preview__image {
  display: block;
  max-width: 100%;
  max-height: 70vh;
  margin: 0 auto;
  object-fit: contain;
}

.drop-area {
  transition: 0.3s ease;
  border-radius: 8px;
  &[data-active='true']:not([readonly]) {
    display: block;
    background-color: #d1f6fa7e;
  }
}
</style>
