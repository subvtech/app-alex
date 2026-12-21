<template>
  <v-dialog v-model="open" max-width="640" :persistent="isGenerating">
    <v-card class="trail-ai-dialog" rounded="lg">
      <v-card-title class="trail-ai-dialog__header d-flex align-center justify-space-between">
        <span class="text-h6 font-weight-medium">{{ $t('pages.trails.ai.generateModalTitle') }}</span>
        <v-btn
          icon="mdi-close"
          variant="text"
          size="small"
          :aria-label="$t('pages.trails.ai.cancel')"
          :disabled="isGenerating"
          @click="close"
        />
      </v-card-title>

      <v-divider class="trail-ai-dialog__divider" />

      <v-card-text class="trail-ai-dialog__content">
        <v-alert v-if="!providers.length" type="warning" variant="tonal" density="compact" class="mb-4">
          {{ $t('pages.trails.ai.noProviders') }}
          <NuxtLink :to="settingsUrl" class="ml-1">
            {{ $t('pages.trails.ai.configureProviders') }}
          </NuxtLink>
        </v-alert>

        <label class="text-body-2 font-weight-medium mb-2 d-block text-slate-700" for="trail-ai-prompt">
          {{ $t('pages.trails.ai.prompt') }}
        </label>
        <v-textarea
          id="trail-ai-prompt"
          v-model="prompt"
          :placeholder="$t('pages.trails.ai.promptPlaceholder')"
          density="comfortable"
          variant="outlined"
          rows="4"
          auto-grow
          hide-details
          class="trail-ai-dialog__prompt"
          :disabled="isGenerating"
        />

        <div v-if="selectedFiles.length" class="d-flex flex-wrap ga-2 mt-3">
          <v-chip
            v-for="(file, index) in selectedFiles"
            :key="`${file.name}-${file.size}-${file.lastModified}-${index}`"
            class="trail-ai-dialog__chip"
            prepend-icon="mdi-paperclip"
            size="small"
            variant="tonal"
            closable
            :disabled="isGenerating"
            @click:close="removeFile(index)"
          >
            {{ file.name }}
          </v-chip>
        </div>

        <v-alert v-if="attachmentError" type="error" variant="tonal" density="compact" class="mt-3">
          {{ attachmentError }}
        </v-alert>

        <input
          ref="fileInputRef"
          class="d-none"
          type="file"
          multiple
          accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,text/plain"
          :disabled="isGenerating"
          @change="handleFilesSelected"
        />
      </v-card-text>

      <v-divider class="trail-ai-dialog__divider" />

      <v-card-actions class="trail-ai-dialog__actions">
        <div class="trail-ai-dialog__actions-content">
          <div class="d-flex align-center ga-2">
            <v-btn
              class="trail-ai-dialog__attach-button"
              variant="outlined"
              rounded="lg"
              :aria-label="$t('pages.trails.ai.attachContext')"
              :disabled="isGenerating"
              @click="openFilePicker"
            >
              <v-icon icon="mdi-paperclip" size="20" />
            </v-btn>

            <v-menu location="top">
              <template #activator="{ props: menuProps }">
                <v-btn
                  v-bind="menuProps"
                  class="trail-ai-dialog__provider-button"
                  variant="outlined"
                  rounded="lg"
                  :disabled="isGenerating || !providers.length"
                  :aria-label="$t('pages.trails.ai.provider')"
                >
                  <v-icon start icon="mdi-creation-outline" size="18" class="text-cyan-darken-1" />
                  {{ selectedProviderOption?.title || $t('pages.trails.ai.provider') }}
                  <v-icon end icon="mdi-chevron-down" size="18" />
                </v-btn>
              </template>
              <v-list density="compact">
                <v-list-item
                  v-for="option in providerOptions"
                  :key="option.value"
                  :active="option.value === selectedProviderId"
                  @click="selectedProviderId = option.value"
                >
                  <v-list-item-title>{{ option.title }}</v-list-item-title>
                  <v-list-item-subtitle>{{ option.model }}</v-list-item-subtitle>
                  <template #append>
                    <v-icon v-if="option.value === selectedProviderId" icon="mdi-check" color="primary" size="small" />
                  </template>
                </v-list-item>
              </v-list>
            </v-menu>
          </div>

          <v-btn
            class="trail-ai-dialog__generate-button"
            variant="flat"
            rounded="lg"
            prepend-icon="mdi-creation-outline"
            :disabled="isGenerateDisabled"
            :loading="isGenerating"
            @click="generate"
          >
            {{ $t('pages.trails.ai.generate') }}
          </v-btn>
        </div>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { useAiProviders } from '~/composables/useAiProviders';
import { useTrailGeneration, type TrailReference } from '~/composables/useTrailGeneration';

interface Props {
  planId: number;
  userId: number;
  username: string;
}

const props = defineProps<Props>();
const open = defineModel<boolean>({ required: true });
const emit = defineEmits<{
  generated: [
    preview: {
      title: string;
      description: string;
      objective: string;
      audience: string;
      stages: Array<{
        title: string;
        objective: string;
        activity: string;
        resources: string;
        durationMinutes: number;
      }>;
    },
    providerId: number,
    prompt: string,
    references: TrailReference[],
  ];
}>();

const { t } = useI18n();
const { setMessage } = useMessageStore();
const { providers } = useAiProviders(props.userId);
const { isGenerating, generate: generateTrail } = useTrailGeneration();

const prompt = ref('');
const selectedProviderId = ref<number | null>(providers.value[0]?.id ?? null);
const selectedFiles = ref<File[]>([]);
const attachmentError = ref('');
const fileInputRef = ref<HTMLInputElement | null>(null);

watch(
  open,
  (isOpen) => {
    if (!isOpen) return;

    prompt.value = '';
    selectedFiles.value = [];
    attachmentError.value = '';
    if (!selectedProviderId.value) selectedProviderId.value = providers.value[0]?.id ?? null;
  },
  { immediate: true },
);

const providerName = (type: string, name: string) =>
  type === 'custom' ? name : t(`components.profile.settings.aiProviders.providerNames.${type}`);

const providerOptions = computed(() =>
  providers.value.map((provider) => ({
    title: providerName(provider.type, provider.name),
    model: provider.model,
    value: provider.id,
  })),
);

const selectedProviderOption = computed(() =>
  providerOptions.value.find((option) => option.value === selectedProviderId.value),
);

const selectedProvider = computed(() => providers.value.find((provider) => provider.id === selectedProviderId.value));

const settingsUrl = computed(() => `/users/${encodeURIComponent(props.username)}/settings`);

const isGenerateDisabled = computed(() => isGenerating.value || !prompt.value.trim() || !selectedProvider.value);

const close = () => {
  if (isGenerating.value) return;
  open.value = false;
};

const openFilePicker = () => {
  fileInputRef.value?.click();
};

const handleFilesSelected = (event: Event) => {
  const input = event.target as HTMLInputElement;
  const addedFiles = Array.from(input.files ?? []);
  const files = [...selectedFiles.value, ...addedFiles];
  const allowedTypes = [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain',
  ];
  const allowedExtensions = /\.(pdf|doc|docx|ppt|pptx|txt)$/i;

  attachmentError.value = '';
  if (files.length > 8) {
    attachmentError.value = t('pages.trails.ai.tooManyAttachments');
  } else if (files.some((file) => !allowedTypes.includes(file.type) && !allowedExtensions.test(file.name))) {
    attachmentError.value = t('pages.trails.ai.invalidAttachment');
  } else if (files.some((file) => file.size > 10 * 1024 * 1024)) {
    attachmentError.value = t('pages.trails.ai.attachmentTooLarge');
  } else {
    selectedFiles.value = files;
  }

  input.value = '';
};

const removeFile = (index: number) => {
  selectedFiles.value.splice(index, 1);
  attachmentError.value = '';
};

const readReferences = async (files: File[] | null): Promise<TrailReference[]> => {
  const allowedTypes = [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain',
  ];
  const allowedExtensions = /\.(pdf|doc|docx|ppt|pptx|txt)$/i;
  const maxFiles = 8;
  const maxSize = 10 * 1024 * 1024;

  attachmentError.value = '';
  if (!files?.length) return [];
  if (files.length > maxFiles) {
    attachmentError.value = t('pages.trails.ai.tooManyAttachments');
    return [];
  }

  const references: TrailReference[] = [];
  for (const file of files.slice(0, maxFiles)) {
    if (!allowedTypes.includes(file.type) && !allowedExtensions.test(file.name)) {
      attachmentError.value = t('pages.trails.ai.invalidAttachment');
      return [];
    }
    if (file.size > maxSize) {
      attachmentError.value = t('pages.trails.ai.attachmentTooLarge');
      return [];
    }

    let content: string | undefined;
    if (file.type === 'text/plain' || /\.txt$/i.test(file.name)) {
      content = await file.text();
    }
    references.push({
      name: file.name,
      type: file.type,
      size: file.size,
      content,
    });
  }
  return references;
};

const generate = async () => {
  const provider = selectedProvider.value;
  if (!provider || !prompt.value.trim()) return;

  const references = await readReferences(selectedFiles.value);
  if (attachmentError.value) return;

  try {
    const preview = await generateTrail({
      planId: props.planId,
      providerId: provider.id,
      provider: {
        type: provider.type,
        model: provider.model,
        endpoint: provider.endpoint,
      },
      prompt: prompt.value.trim(),
      references,
    });

    if (!preview) return;
    emit('generated', preview, provider.id, prompt.value.trim(), references);
    open.value = false;
  } catch (error: any) {
    console.error('[GenerateWithAi]', error);
    setMessage(error?.data?.message || error?.message || t('pages.trails.ai.generateError'), 'error', true);
  }
};
</script>

<style scoped lang="scss">
.trail-ai-dialog {
  width: 100%;
  background: #ffffff;
}

.trail-ai-dialog__header {
  min-height: 60px;
  padding: 12px 24px;
}

.trail-ai-dialog__divider {
  border-color: #e5e7eb !important;
  opacity: 1 !important;
}

.trail-ai-dialog__content {
  padding: 20px 24px 24px;
}

.trail-ai-dialog__prompt :deep(.v-field) {
  border-radius: 8px;
  --v-field-border-opacity: 1;
}

.trail-ai-dialog__prompt :deep(.v-field__outline) {
  color: #cbd5e1 !important;
}

.trail-ai-dialog__prompt :deep(.v-field--focused .v-field__outline) {
  color: #00b8d4 !important;
}

.trail-ai-dialog__prompt :deep(.v-field__input) {
  min-height: 130px;
  align-items: flex-start;
  font-size: 14px;
}

.trail-ai-dialog__chip {
  background-color: #eef2f6 !important;
  color: #334155 !important;
  font-weight: 500;
}

.trail-ai-dialog__actions {
  min-height: 64px;
  padding: 12px 24px;
}

.trail-ai-dialog__actions-content {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
}

.trail-ai-dialog__attach-button {
  width: 40px;
  min-width: 40px;
  height: 40px;
  padding: 0 !important;
  border-color: #cbd5e1 !important;
  color: #475569 !important;
}

.trail-ai-dialog__provider-button {
  height: 40px;
  min-height: 40px;
  padding: 0 16px !important;
  border-color: #cbd5e1 !important;
  color: #334155 !important;
  font-size: 14px;
  font-weight: 500;
  text-transform: none;
  letter-spacing: normal;
}

.trail-ai-dialog__generate-button {
  height: 40px;
  min-height: 40px;
  min-width: 132px;
  padding: 0 24px !important;
  background-color: #00b8d4 !important;
  color: #ffffff !important;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.trail-ai-dialog__generate-button:hover {
  background-color: #00a0b8 !important;
}

.trail-ai-dialog__generate-button:disabled {
  background-color: #e2e8f0 !important;
  color: #94a3b8 !important;
  opacity: 1 !important;
}

@media (max-width: 600px) {
  .trail-ai-dialog__header {
    padding: 12px 16px;
  }

  .trail-ai-dialog__content {
    padding: 16px;
  }

  .trail-ai-dialog__actions {
    padding: 12px 16px;
  }

  .trail-ai-dialog__actions-content {
    flex-wrap: wrap;
    gap: 10px;
  }
}
</style>
