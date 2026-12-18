<template>
  <alex-learningplan-trails-ai-creator
    v-if="validContext && user"
    :plan-id="planId"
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
const planId = computed(() => Number(route.params.planId));
const draftId = computed(() => (typeof route.query.draftId === 'string' ? route.query.draftId : undefined));
const validContext = computed(
  () => Number.isSafeInteger(planId.value) && planId.value > 0 && !!user.value?.id && !!user.value?.username,
);

const backToTrails = () => {
  router.push(
    Number.isSafeInteger(planId.value) && planId.value > 0
      ? `/learning-plans/${planId.value}/trails`
      : '/learning-plans',
  );
};
</script>
