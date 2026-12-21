<template>
  <div class="ai-trail-creator d-flex flex-column ga-4">
    <div class="d-flex align-center ga-3">
      <v-btn icon="mdi-arrow-left" variant="text" :aria-label="$t('pages.trails.ai.back')" @click="emit('back')" />
      <div class="flex-grow-1">
        <h1 class="text-h4">{{ $t('pages.trails.ai.title') }}</h1>
        <p class="text-body-2 text-medium-emphasis">
          {{ $t('pages.trails.ai.description') }}
        </p>
      </div>
      <v-select
        v-if="providers.length"
        v-model="selectedProviderId"
        :items="providerOptions"
        item-title="title"
        item-value="value"
        :label="$t('pages.trails.ai.provider')"
        density="compact"
        hide-details
        class="provider-select"
        :disabled="isPublished"
      />
    </div>

    <v-alert v-if="!providers.length" type="info" variant="tonal">
      {{ $t('pages.trails.ai.noProviders') }}
      <NuxtLink :to="settingsUrl" class="ml-1">
        {{ $t('pages.trails.ai.configureProviders') }}
      </NuxtLink>
    </v-alert>

    <v-alert v-if="draftUnavailable" type="warning" variant="tonal">
      {{ $t('pages.trails.ai.draftUnavailable') }}
      <NuxtLink :to="listUrl" class="ml-1">
        {{ $t('pages.trails.ai.back') }}
      </NuxtLink>
    </v-alert>

    <template v-if="draft">
      <v-alert v-if="isPublished" type="success" variant="tonal">
        {{ $t('pages.trails.ai.published') }}
      </v-alert>

      <div class="creator-grid">
        <v-card class="chat-panel d-flex flex-column" variant="outlined">
          <div class="chat-history d-flex flex-column ga-3 pa-4" aria-live="polite">
            <p v-if="!draft.messages.length" class="text-body-2 text-medium-emphasis">
              {{ $t('pages.trails.ai.chatIntroduction') }}
            </p>

            <div v-for="message in draft.messages" :key="message.id" class="chat-message" :class="message.role">
              <span class="text-caption font-weight-bold">
                {{ message.role === 'teacher' ? $t('pages.trails.ai.teacher') : $t('pages.trails.ai.assistant') }}
              </span>
              <p class="text-body-2">{{ message.content }}</p>
            </div>

            <div v-if="isGenerating" class="d-flex align-center ga-2 text-medium-emphasis">
              <v-progress-circular indeterminate size="18" width="2" />
              {{ $t('pages.trails.ai.generating') }}
            </div>
          </div>

          <v-divider />

          <div class="d-flex flex-column ga-3 pa-4">
            <template v-if="!draft.generated">
              <v-text-field v-model="topic" :label="$t('pages.trails.ai.topic')" :disabled="isPublished" required />
              <v-text-field v-model="audience" :label="$t('pages.trails.ai.audience')" :disabled="isPublished" />
              <v-text-field v-model="objective" :label="$t('pages.trails.ai.objective')" :disabled="isPublished" />
            </template>

            <div v-if="draft.references.length" class="d-flex flex-wrap ga-2">
              <v-chip
                v-for="reference in draft.references"
                :key="reference.id"
                :closable="!isPublished"
                @click:close="removeReference(reference.id)"
              >
                {{ reference.name }}
              </v-chip>
            </div>

            <v-file-input
              v-if="!isPublished"
              multiple
              accept=".pdf,.doc,.docx,.ppt,.pptx,.txt"
              prepend-icon="mdi-paperclip"
              :label="$t('pages.trails.ai.references')"
              hide-details
              @update:model-value="addReferences"
            />

            <v-textarea
              v-model="messageText"
              :label="draft.generated ? $t('pages.trails.ai.improvement') : $t('pages.trails.ai.initialRequest')"
              :placeholder="
                draft.generated
                  ? $t('pages.trails.ai.improvementPlaceholder')
                  : $t('pages.trails.ai.initialRequestPlaceholder')
              "
              rows="3"
              auto-grow
              :disabled="isPublished || !providers.length"
              @keydown.ctrl.enter.prevent="sendMessage"
            />

            <div class="d-flex justify-end">
              <v-btn
                color="primary"
                :prepend-icon="draft.generated ? 'mdi-auto-fix' : 'mdi-send'"
                :loading="isGenerating"
                :disabled="isSendDisabled"
                @click="sendMessage"
              >
                {{ draft.generated ? $t('pages.trails.ai.improve') : $t('pages.trails.ai.send') }}
              </v-btn>
            </div>
          </div>
        </v-card>

        <v-card class="preview-panel" variant="outlined">
          <v-card-title>{{ $t('pages.trails.ai.preview') }}</v-card-title>
          <v-card-text v-if="!draft.generated" class="text-body-2 text-medium-emphasis">
            {{ $t('pages.trails.ai.emptyPreview') }}
          </v-card-text>

          <v-card-text v-else class="d-flex flex-column ga-3">
            <v-text-field
              v-model="draft.title"
              :label="$t('pages.trails.ai.trailTitle')"
              :disabled="isPublished"
              hide-details
            />
            <v-textarea
              v-model="draft.description"
              :label="$t('pages.trails.ai.trailDescription')"
              :disabled="isPublished"
              rows="2"
              auto-grow
              hide-details
            />
            <v-text-field
              v-model="draft.objective"
              :label="$t('pages.trails.ai.objective')"
              :disabled="isPublished"
              hide-details
            />
            <v-text-field
              v-model="draft.audience"
              :label="$t('pages.trails.ai.audience')"
              :disabled="isPublished"
              hide-details
            />

            <h2 class="text-h6 mt-2">
              {{ $t('pages.trails.ai.stages') }}
            </h2>
            <v-card v-for="(stage, index) in draft.stages" :key="stage.id" variant="tonal" class="pa-3">
              <div class="d-flex align-center ga-2 mb-2">
                <span class="text-subtitle-2 flex-grow-1">
                  {{ $t('pages.trails.ai.stageNumber', { number: index + 1 }) }}
                </span>
                <v-btn
                  icon="mdi-arrow-up"
                  size="x-small"
                  variant="text"
                  :aria-label="$t('pages.trails.ai.moveStageUp', { number: index + 1 })"
                  :disabled="isPublished || index === 0"
                  @click="moveStage(index, -1)"
                />
                <v-btn
                  icon="mdi-arrow-down"
                  size="x-small"
                  variant="text"
                  :aria-label="$t('pages.trails.ai.moveStageDown', { number: index + 1 })"
                  :disabled="isPublished || index === draft.stages.length - 1"
                  @click="moveStage(index, 1)"
                />
                <v-btn
                  icon="mdi-trash-can-outline"
                  size="x-small"
                  variant="text"
                  color="error"
                  :aria-label="$t('pages.trails.ai.removeStage', { number: index + 1 })"
                  :disabled="isPublished || draft.stages.length <= 1"
                  @click="removeStage(index)"
                />
              </div>
              <v-text-field
                v-model="stage.title"
                :label="$t('pages.trails.ai.stageTitle')"
                :disabled="isPublished"
                density="compact"
                hide-details
              />
              <v-text-field
                v-model="stage.objective"
                :label="$t('pages.trails.ai.stageObjective')"
                :disabled="isPublished"
                density="compact"
                hide-details
              />
              <v-textarea
                v-model="stage.activity"
                :label="$t('pages.trails.ai.activity')"
                :disabled="isPublished"
                density="compact"
                rows="2"
                auto-grow
                hide-details
              />
              <v-text-field
                v-model="stage.resources"
                :label="$t('pages.trails.ai.suggestedResources')"
                :disabled="isPublished"
                density="compact"
                hide-details
              />
              <v-text-field
                v-model.number="stage.durationMinutes"
                type="number"
                min="5"
                max="240"
                :label="$t('pages.trails.ai.durationMinutes')"
                :disabled="isPublished"
                density="compact"
                hide-details
              />
            </v-card>

            <v-btn
              v-if="!isPublished"
              prepend-icon="mdi-plus"
              variant="text"
              class="align-self-start"
              @click="addStage"
            >
              {{ $t('pages.trails.ai.addStage') }}
            </v-btn>

            <div v-if="draft.revisionNotes.length" class="d-flex flex-column ga-2">
              <h3 class="text-subtitle-1">{{ $t('pages.trails.ai.refinements') }}</h3>
              <v-chip v-for="(note, index) in draft.revisionNotes" :key="index">
                {{ note }}
              </v-chip>
            </div>

            <v-alert v-if="publishError" type="warning" variant="tonal">
              {{ $t('pages.trails.ai.invalidDraft') }}
            </v-alert>

            <div class="d-flex justify-end ga-2 mt-2">
              <v-btn v-if="isPublished" variant="text" @click="emit('back')">
                {{ $t('pages.trails.ai.backToTrails') }}
              </v-btn>
              <v-btn
                v-else
                color="primary"
                prepend-icon="mdi-publish"
                :disabled="!canPublish || isGenerating"
                :loading="isGenerating"
                @click="publish"
              >
                {{ $t('pages.trails.ai.approveSave') }}
              </v-btn>
            </div>
          </v-card-text>
        </v-card>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAiProviders } from '~/composables/useAiProviders';
import { useAiTrailMocks, type AiTrailDraft } from '~/composables/useAiTrailMocks';
import { useTrailGeneration, type GeneratedTrailPreview } from '~/composables/useTrailGeneration';

interface CreatorProps {
  planId: number;
  userId: number;
  username: string;
  draftId?: string;
}

const props = withDefaults(defineProps<CreatorProps>(), {
  draftId: undefined,
});
const emit = defineEmits<{
  back: [];
  published: [draftId: string];
}>();

const { t } = useI18n();
const { providers } = useAiProviders(props.userId);
const trailMocks = useAiTrailMocks(props.userId);
const trailGeneration = useTrailGeneration();
const { create } = useStrapi();
const learningPlanStore = useLearningPlanStore();
const activeDraft = ref<AiTrailDraft | undefined>();
if (props.draftId) {
  const requestedDraft = trailMocks.getDraft(props.draftId);
  if (requestedDraft?.planId === props.planId) {
    activeDraft.value = requestedDraft;
  }
} else {
  activeDraft.value = trailMocks.createDraft(props.planId, providers.value[0]?.id ?? null);
}
const draftUnavailable = ref(!!props.draftId && !activeDraft.value);
const selectedProviderId = ref<number | null>(activeDraft.value?.providerId ?? providers.value[0]?.id ?? null);
const topic = ref('');
const audience = ref('');
const objective = ref('');
const messageText = ref('');
const isGenerating = ref(false);
const publishError = ref(false);

const draft = computed(() => activeDraft.value);
const isPublished = computed(() => draft.value?.status === 'published');
const selectedProvider = computed(() => providers.value.find((provider) => provider.id === selectedProviderId.value));
const providerName = (type: string, name: string) =>
  type === 'custom' ? name : t(`components.profile.settings.aiProviders.providerNames.${type}`);
const providerOptions = computed(() =>
  providers.value.map((provider) => ({
    title: providerName(provider.type, provider.name),
    value: provider.id,
  })),
);
const listUrl = computed(() => `/learning-plans/${props.planId}/trails`);
const settingsUrl = computed(() => `/users/${encodeURIComponent(props.username)}/settings`);
const isSendDisabled = computed(() => {
  if (!draft.value || isGenerating.value || isPublished.value || !selectedProvider.value || !messageText.value.trim()) {
    return true;
  }

  return !draft.value.generated && !topic.value.trim();
});
const canPublish = computed(
  () =>
    !!draft.value &&
    draft.value.generated &&
    !!draft.value.title.trim() &&
    draft.value.stages.length > 0 &&
    !isPublished.value,
);

watch(selectedProviderId, (providerId) => {
  if (draft.value) {
    draft.value.providerId = providerId;
  }
});

const formatInitialMessage = (request: string) => {
  const values = [
    `${t('pages.trails.ai.topic')}: ${topic.value.trim()}`,
    audience.value.trim() ? `${t('pages.trails.ai.audience')}: ${audience.value.trim()}` : '',
    objective.value.trim() ? `${t('pages.trails.ai.objective')}: ${objective.value.trim()}` : '',
    `${t('pages.trails.ai.initialRequest')}: ${request}`,
  ];

  return values.filter(Boolean).join('\n');
};

const createMockStage = (
  title: string,
  objectiveText: string,
  activity: string,
  resources: string,
  durationMinutes: number,
) => ({ title, objective: objectiveText, activity, resources, durationMinutes });

const generateInitialDraft = (currentDraft: AiTrailDraft) => {
  const subject = topic.value.trim();
  currentDraft.title = t('pages.trails.ai.generatedTitle', { topic: subject });
  currentDraft.description = t('pages.trails.ai.generatedDescription', { topic: subject });
  currentDraft.objective = objective.value.trim() || t('pages.trails.ai.generatedObjective', { topic: subject });
  currentDraft.audience = audience.value.trim();
  currentDraft.generated = true;

  const stages = [
    createMockStage(
      t('pages.trails.ai.defaultStages.explore'),
      t('pages.trails.ai.defaultObjectives.explore', { topic: subject }),
      t('pages.trails.ai.defaultActivities.explore', { topic: subject }),
      t('pages.trails.ai.defaultResources.explore'),
      30,
    ),
    createMockStage(
      t('pages.trails.ai.defaultStages.practice'),
      t('pages.trails.ai.defaultObjectives.practice', { topic: subject }),
      t('pages.trails.ai.defaultActivities.practice', { topic: subject }),
      t('pages.trails.ai.defaultResources.practice'),
      45,
    ),
    createMockStage(
      t('pages.trails.ai.defaultStages.reflect'),
      t('pages.trails.ai.defaultObjectives.reflect', { topic: subject }),
      t('pages.trails.ai.defaultActivities.reflect', { topic: subject }),
      t('pages.trails.ai.defaultResources.reflect'),
      30,
    ),
  ];

  stages.forEach((stage) => trailMocks.addStage(currentDraft.id, stage));
  trailMocks.addMessage(currentDraft.id, 'assistant', t('pages.trails.ai.initialReply', { topic: subject }));
};

const applyRefinement = (currentDraft: AiTrailDraft, request: string) => {
  const normalizedRequest = request.toLowerCase();
  const shouldAddStage = /adicion|inclu|mais uma etapa|acresc|add|include|another stage/.test(normalizedRequest);
  const shouldRemoveStage = /remov|menos etapas|menos uma etapa|reduz.*etapas?|remove|fewer stages?/.test(
    normalizedRequest,
  );

  if (shouldAddStage) {
    trailMocks.addStage(
      currentDraft.id,
      createMockStage(
        t('pages.trails.ai.additionalStage'),
        t('pages.trails.ai.additionalStageObjective'),
        t('pages.trails.ai.additionalStageActivity'),
        t('pages.trails.ai.additionalStageResources'),
        30,
      ),
    );
    trailMocks.addMessage(currentDraft.id, 'assistant', t('pages.trails.ai.addStageReply'));
    return;
  }

  if (shouldRemoveStage && currentDraft.stages.length > 1) {
    currentDraft.stages.pop();
    trailMocks.addMessage(currentDraft.id, 'assistant', t('pages.trails.ai.removeStageReply'));
    return;
  }

  currentDraft.revisionNotes.push(request);
  trailMocks.addMessage(currentDraft.id, 'assistant', t('pages.trails.ai.refinementReply'));
};

const sendMessage = async () => {
  const currentDraft = draft.value;
  const request = messageText.value.trim();
  if (!currentDraft || isSendDisabled.value) return;

  trailMocks.addMessage(currentDraft.id, 'teacher', currentDraft.generated ? request : formatInitialMessage(request));
  messageText.value = '';
  isGenerating.value = true;
  try {
    const provider = selectedProvider.value;
    if (!provider) return;

    const references = currentDraft.references.map((reference) => ({
      name: reference.name,
      type: reference.type,
      size: reference.size,
      content: reference.content,
    }));
    const providerPayload = {
      type: provider.type,
      model: provider.model,
      endpoint: provider.endpoint,
    };

    let preview: GeneratedTrailPreview | null;
    if (currentDraft.generated) {
      preview = await trailGeneration.refine({
        planId: props.planId,
        providerId: provider.id,
        provider: providerPayload,
        instructions: request,
        currentPreview: {
          title: currentDraft.title,
          description: currentDraft.description,
          objective: currentDraft.objective,
          audience: currentDraft.audience,
          stages: currentDraft.stages,
        },
        references,
      });
    } else {
      preview = await trailGeneration.generate({
        planId: props.planId,
        providerId: provider.id,
        provider: providerPayload,
        prompt: formatInitialMessage(request),
        references,
      });
    }

    if (!preview) return;

    currentDraft.title = preview.title;
    currentDraft.description = preview.description;
    currentDraft.objective = preview.objective;
    currentDraft.audience = preview.audience;
    currentDraft.generated = true;
    currentDraft.stages = preview.stages.map((stage, index) => ({
      ...stage,
      id: `stage-${currentDraft.id}-${Date.now()}-${index}`,
    }));
    if (currentDraft.generated && !currentDraft.messages.some((message) => message.role === 'assistant')) {
      trailMocks.addMessage(
        currentDraft.id,
        'assistant',
        t('pages.trails.ai.initialReply', { topic: topic.value.trim() || preview.title }),
      );
    } else if (request) {
      currentDraft.revisionNotes.push(request);
      trailMocks.addMessage(currentDraft.id, 'assistant', t('pages.trails.ai.refinementReply'));
    }
  } catch (error: any) {
    console.error('[AiCreator]', error);
    const { setMessage } = useMessageStore();
    setMessage(
      error?.data?.message ||
        error?.message ||
        (draft.value?.generated ? t('pages.trails.ai.refineError') : t('pages.trails.ai.generateError')),
      'error',
      true,
    );
  } finally {
    isGenerating.value = false;
  }
};

const addReferences = (files: File[] | File | null) => {
  const currentDraft = draft.value;
  if (!currentDraft || !files) return;

  const selectedFiles = Array.isArray(files) ? files : [files];
  selectedFiles.forEach((file) => trailMocks.addReference(currentDraft.id, file));
};

const removeReference = (referenceId: string) => {
  if (!draft.value) return;
  trailMocks.removeReference(draft.value.id, referenceId);
};

const addStage = () => {
  if (!draft.value) return;

  trailMocks.addStage(draft.value.id, createMockStage(t('pages.trails.ai.newStage'), '', '', '', 30));
};

const moveStage = (index: number, direction: -1 | 1) => {
  const stages = draft.value?.stages;
  if (!stages) return;

  const nextIndex = index + direction;
  if (nextIndex < 0 || nextIndex >= stages.length) return;

  const [stage] = stages.splice(index, 1);
  stages.splice(nextIndex, 0, stage);
};

const removeStage = (index: number) => {
  if (!draft.value || draft.value.stages.length <= 1) return;
  draft.value.stages.splice(index, 1);
};

const toTipTapDocument = (currentDraft: AiTrailDraft) => {
  const content: Array<Record<string, any>> = [];
  content.push({
    type: 'heading',
    attrs: { level: 1 },
    content: [{ type: 'text', text: currentDraft.title }],
  });
  content.push({
    type: 'paragraph',
    content: [{ type: 'text', text: currentDraft.description }],
  });

  currentDraft.stages.forEach((stage, index) => {
    content.push({
      type: 'heading',
      attrs: { level: 2 },
      content: [{ type: 'text', text: `${index + 1}. ${stage.title}` }],
    });
    if (stage.objective) {
      content.push({
        type: 'paragraph',
        content: [{ type: 'text', text: `${t('pages.trails.ai.stageObjective')}: ${stage.objective}` }],
      });
    }
    if (stage.activity) {
      content.push({
        type: 'paragraph',
        content: [{ type: 'text', text: stage.activity }],
      });
    }
    if (stage.resources) {
      content.push({
        type: 'paragraph',
        content: [{ type: 'text', text: `${t('pages.trails.ai.suggestedResources')}: ${stage.resources}` }],
      });
    }
  });

  return { type: 'doc', content };
};

const publish = async () => {
  const currentDraft = draft.value;
  if (!currentDraft || !canPublish.value) {
    publishError.value = true;
    return;
  }

  const standardStructure = learningPlanStore.learningPlan?.learning_structures?.find(
    (structure) => structure.type === 'standard',
  );
  if (!standardStructure) {
    publishError.value = true;
    const { setMessage } = useMessageStore();
    setMessage(t('pages.trails.error'), 'error', true);
    return;
  }

  publishError.value = false;
  isGenerating.value = true;
  try {
    const trailResponse = await create('trails', {
      title: currentDraft.title,
      description: currentDraft.description,
      learning_structure: standardStructure.id,
    });
    const trailId = trailResponse.data.id;

    await create('structures', {
      time: Date.now(),
      version: 'tiptap-1.0',
      blocks: toTipTapDocument(currentDraft),
      trail: trailId,
    });

    trailMocks.publishDraft(currentDraft.id);
    emit('published', currentDraft.id);
  } catch (error) {
    console.error('[AiCreator publish]', error);
    const { setMessage } = useMessageStore();
    setMessage(t('pages.trails.error'), 'error', true);
  } finally {
    isGenerating.value = false;
  }
};
</script>

<style scoped lang="scss">
.ai-trail-creator {
  min-height: 60vh;
}

.provider-select {
  max-width: 260px;
}

.creator-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(320px, 0.95fr);
  align-items: start;
  gap: 20px;
}

.chat-panel,
.preview-panel {
  min-width: 0;
}

.chat-history {
  min-height: 280px;
  max-height: 520px;
  overflow-y: auto;
}

.chat-message {
  max-width: 92%;
  padding: 12px 16px;
  border-radius: 12px;
  white-space: pre-wrap;
}

.chat-message.teacher {
  align-self: flex-end;
  background: rgb(var(--v-theme-primary));
  color: white;
}

.chat-message.assistant {
  align-self: flex-start;
  background: rgb(var(--v-theme-gray-100));
  color: rgb(var(--v-theme-gray-800));
}

.chat-message p {
  margin: 4px 0 0;
  white-space: pre-wrap;
}

@media (max-width: 960px) {
  .creator-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .provider-select {
    max-width: 200px;
  }
}

@media (max-width: 600px) {
  .ai-trail-creator > .d-flex.align-center {
    flex-wrap: wrap;
  }

  .provider-select {
    width: 100%;
    max-width: none;
  }
}
</style>
