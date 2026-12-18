<template>
  <alex-learningplan-trails-ai-creator
    v-if="validContext && user"
    :plan-id="courseId"
    :user-id="user.id"
    :username="user.username"
    :draft-id="draftId"
    @back="backToTrails"
    @published="backToTrails"
  />
  <v-alert v-else type="error" variant="tonal">
    {{ $t('pages.trails.ai.invalidContext') }}
    <v-btn variant="text" @click="backToTrails">
      {{ $t('pages.trails.ai.back') }}
    </v-btn>
  </v-alert>
</template>

<script setup lang="ts">
import type { User } from '~/models/user.model';

definePageMeta({
  middleware: 'auth',
});

const route = useRoute();
const router = useRouter();
const user = useStrapiUser<User>();
const courseId = computed(() => Number(route.params.id));
const draftId = computed(() => (typeof route.query.draftId === 'string' ? route.query.draftId : undefined));
const validContext = computed(
  () => Number.isSafeInteger(courseId.value) && courseId.value > 0 && !!user.value?.id && !!user.value?.username,
);

const backToTrails = () => {
  router.push(
    Number.isSafeInteger(courseId.value) && courseId.value > 0 ? `/courses/${courseId.value}/trails` : '/courses/me',
  );
};
</script>
