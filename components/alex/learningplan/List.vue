<template>
  <v-container fluid>
    <v-row justify="center" align="center" width="100%">
      <v-col cols="12">
        <v-row justify="space-between" align="center">
          <v-col v-if="learningPlans.length" cols="3">
            <v-text-field :label="searchText" outlined background-color="white" dense />
          </v-col>
          <v-menu v-if="parentLearningPlan">
            <template #activator="{ props: menuProps }">
              <alex-custom-button v-bind="menuProps" size="small">
                {{ newButtonText }}
              </alex-custom-button>
            </template>
            <v-list>
              <v-list-item @click="openModal = true">
                <template #prepend>
                  <v-icon icon="mdi-pencil-outline" />
                </template>
                <v-list-item-title>
                  {{ $t('components.learningPlan.list.createManually') }}
                </v-list-item-title>
              </v-list-item>
              <v-list-item @click="createAiTrail">
                <template #prepend>
                  <v-icon icon="mdi-auto-fix" />
                </template>
                <v-list-item-title>
                  {{ $t('components.learningPlan.list.createWithAi') }}
                </v-list-item-title>
              </v-list-item>
            </v-list>
          </v-menu>
          <alex-custom-button
            v-if="parentLearningPlan"
            class="ml-2"
            variant="secondary"
            size="small"
            prepend-icon="mdi-creation-outline"
            @click="generateWithAiDialog = true"
          >
            {{ $t('pages.trails.ai.generateModalTitle') }}
          </alex-custom-button>
          <alex-custom-button v-else size="small" @click="openModal = true">
            {{ newButtonText }}
          </alex-custom-button>
        </v-row>
      </v-col>
      <v-row>
        <v-col v-for="(learningPlan, i) in learningPlans" :key="`plan-${i}`" cols="3">
          <app-learning-plan-card :learning-plan="learningPlan" :view-plan-url="getPlanUrl(learningPlan)" />
        </v-col>
        <v-col v-for="trail in mockTrails" :key="trail.id" cols="3">
          <v-card class="rounded-xl learningplan-card" :to="getAiTrailUrl(trail.id)">
            <v-img class="rounded-xl ma-2" src="/images/cover_image_course.svg" height="112" cover />
            <v-card-title class="plan-title">
              {{ trail.title }}
            </v-card-title>
            <v-card-subtitle class="subtitle mt-4">
              <div class="description">{{ trail.description }}</div>
              <div class="mt-2">
                {{
                  $t('pages.trails.ai.stageCount', {
                    count: trail.stages.length,
                  })
                }}
              </div>
            </v-card-subtitle>
            <v-divider />
            <v-card-actions class="justify-end">
              <v-btn color="accent">
                {{ $t('pages.trails.ai.openPreview') }}
              </v-btn>
            </v-card-actions>
          </v-card>
        </v-col>
      </v-row>
    </v-row>
    <v-dialog v-model="openModal" width="30%" persistent>
      <v-form ref="createForm" v-model="formValid" @submit.prevent="submit">
        <v-card width="100%" class="pa-3">
          <v-card-title>{{ createPanText }}</v-card-title>
          <v-row justify="start" class="pa-5" dense>
            <v-col cols="12">
              <v-text-field
                v-model="creationForm.title"
                :rules="rules.title"
                :label="$t('components.learningPlan.list.title')"
                outlined
              />
            </v-col>
            <v-col cols="12">
              <v-file-input
                v-model="creationForm.image"
                :rules="rules.image"
                accept="image/png, image/jpeg"
                :label="$t('components.learningPlan.list.image')"
                prepend-inner-icon="mdi-camera"
                prepend-icon=""
                outlined
                chips
              />
            </v-col>
            <v-col cols="12">
              <v-row justify="center">
                <v-btn class="mr-3" @click="cancelCreation">{{ $t('components.learningPlan.list.cancel') }}</v-btn>
                <v-btn color="primary" :disabled="!formValid" :loading="saving" type="submit">
                  {{ $t('components.learningPlan.list.submit') }}
                </v-btn>
              </v-row>
            </v-col>
          </v-row>
        </v-card>
      </v-form>
    </v-dialog>
    <alex-learningplan-trails-dialogs-generate-with-ai
      v-if="parentLearningPlan && currentUser"
      v-model="generateWithAiDialog"
      :plan-id="parentLearningPlan.id"
      :user-id="currentUser.id"
      :username="currentUser.username"
      @generated="openGeneratedPreview"
    />
  </v-container>
</template>
<script setup lang="ts">
import type { Strapi4ResponseData } from '@nuxtjs/strapi/dist/runtime/types';
import type { LearningPlan } from '~/models/learningPlan.model';

const i18n = useI18n();

const messageStore = useMessageStore();
const { requiredRule, min5CharactersRule } = formRules;

const strapi = useStrapiClient();
const router = useRouter();
const currentUser = useStrapiUser();

const props = defineProps({
  learningPlans: {
    type: Array as PropType<Strapi4ResponseData<LearningPlan>[]>,
    required: true,
  },
  parentLearningPlan: {
    type: Object as PropType<Strapi4ResponseData<LearningPlan>>,
    default: () => null,
  },
});

const openModal = ref(false);
const generateWithAiDialog = ref(false);
const formValid = ref(false);
const rules = ref({
  title: [requiredRule, min5CharactersRule],
  image: [],
});

const creationForm = ref<{
  title: string;
  image: null | any;
}>({
  title: '',
  image: null,
});
const saving = ref(false);

const createForm = ref();
const { drafts: aiTrailDrafts } = useAiTrailMocks(currentUser.value?.id ?? 0);

const mockTrails = computed(() => {
  const planId = props.parentLearningPlan?.id;
  if (!planId) return [];

  return aiTrailDrafts.value.filter((draft) => draft.planId === planId && draft.status === 'published');
});

const searchText = computed(() => {
  return props.parentLearningPlan
    ? i18n.t('components.learningPlan.list.searchTrail')
    : i18n.t('components.learningPlan.list.searchPlan');
});

const newButtonText = computed(() => {
  return props.parentLearningPlan
    ? i18n.t('components.learningPlan.list.newTrail')
    : i18n.t('components.learningPlan.list.newPlan');
});

const createPanText = computed(() => {
  return props.parentLearningPlan
    ? i18n.t('components.learningPlan.list.createTrail')
    : i18n.t('components.learningPlan.list.createPlan');
});

const getPlanUrl = (learningPlan) => {
  return props.parentLearningPlan
    ? `/learning-plans/${props.parentLearningPlan.id}/trails/${learningPlan.id}`
    : `/learning-plans/${learningPlan.id}`;
};
const getAiTrailUrl = (draftId: string) =>
  `/learning-plans/${props.parentLearningPlan?.id}/trails/create-with-ai?draftId=${encodeURIComponent(draftId)}`;

const createAiTrail = () => {
  if (!props.parentLearningPlan) return;

  router.push(`/learning-plans/${props.parentLearningPlan.id}/trails/create-with-ai`);
};

const openGeneratedPreview = (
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
  references: Array<{ name: string; type: string; size: number; content?: string }>,
) => {
  if (!props.parentLearningPlan) return;

  const trailMocks = useAiTrailMocks(currentUser.value?.id ?? 0);
  const draft = trailMocks.createDraft(props.parentLearningPlan.id, providerId);
  draft.title = preview.title;
  draft.description = preview.description;
  draft.objective = preview.objective;
  draft.audience = preview.audience;
  draft.generated = true;
  draft.messages.push({
    id: `message-preview-${draft.id}`,
    role: 'teacher',
    content: prompt,
  });

  preview.stages.forEach((stage) => trailMocks.addStage(draft.id, stage));
  references.forEach((reference) => trailMocks.addReference(draft.id, reference));

  router.push(
    `/learning-plans/${props.parentLearningPlan.id}/trails/create-with-ai?draftId=${encodeURIComponent(draft.id)}`,
  );
};

const cancelCreation = () => {
  openModal.value = false;
  createForm.value.reset();
};

const submit = async () => {
  if (!formValid.value) return;
  saving.value = true;

  const { image, title } = creationForm.value;

  const formData = new FormData();
  const user = useStrapiUser();
  const isTrail = !!props.parentLearningPlan;
  const parentPlanId = (props.parentLearningPlan || {}).id;
  const data: any = { title, author: user.value?.id, learningplan: undefined };

  if (isTrail) {
    data.learningplan = props.parentLearningPlan.id;
  }
  data.slug = title.trim().replace(/\s+/g, '_').toLocaleLowerCase();
  data.start_date = new Date();

  formData.append('data', JSON.stringify(data));

  if (image) {
    formData.append('files.image', image[0], image[0].name);
  }

  try {
    const res = await strapi<LearningPlan>('learningplans', {
      method: 'POST',
      body: formData,
    });

    router.push(isTrail ? `/learning-plans/${parentPlanId}/trails/${res.id}` : `/learning-plans/${res.id}`);
  } catch (err) {
    saving.value = false;
    messageStore.message = err as string;
    messageStore.show = true;
    messageStore.color = 'red';
  } finally {
    saving.value = false;
  }
};
</script>
