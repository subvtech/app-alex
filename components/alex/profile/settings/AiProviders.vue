<template>
  <alex-custom-card :title="$t('components.profile.settings.aiProviders.title')" full-width no-footer>
    <template #content>
      <div class="d-flex flex-column ga-4 w-100">
        <p class="text-body-2 text-medium-emphasis">
          {{ $t('components.profile.settings.aiProviders.description') }}
        </p>

        <div class="d-flex justify-end">
          <v-btn color="primary" prepend-icon="mdi-plus" @click="openCreateDialog">
            {{ $t('components.profile.settings.aiProviders.addProvider') }}
          </v-btn>
        </div>

        <div v-if="providers.length" class="d-flex flex-column ga-3">
          <v-card v-for="provider in providers" :key="provider.id" variant="outlined">
            <v-card-text class="d-flex flex-column flex-sm-row align-sm-center ga-3">
              <v-icon icon="mdi-robot-outline" color="primary" size="32" />

              <div class="flex-grow-1">
                <div class="d-flex align-center flex-wrap ga-2">
                  <strong>{{ providerName(provider) }}</strong>
                  <v-chip size="small" :color="provider.status === 'connected' ? 'success' : 'default'">
                    {{
                      provider.status === 'connected'
                        ? $t('components.profile.settings.aiProviders.status.connected')
                        : $t('components.profile.settings.aiProviders.status.notTested')
                    }}
                  </v-chip>
                </div>
                <div class="text-body-2 text-medium-emphasis">{{ provider.model }}</div>
                <div v-if="provider.endpoint" class="text-body-2 text-medium-emphasis">
                  {{ provider.endpoint }}
                </div>
                <div v-if="provider.credential" class="text-body-2 text-medium-emphasis">
                  {{ $t('components.profile.settings.aiProviders.credential') }}: ••••••••••••
                </div>
              </div>

              <div class="d-flex flex-wrap ga-2">
                <v-btn variant="text" size="small" @click="testProvider(provider)">
                  {{ $t('components.profile.settings.aiProviders.testConnection') }}
                </v-btn>
                <v-btn
                  icon="mdi-pencil-outline"
                  variant="text"
                  size="small"
                  :aria-label="
                    $t('components.profile.settings.aiProviders.editProvider', {
                      name: providerName(provider),
                    })
                  "
                  @click="openEditDialog(provider)"
                />
                <v-btn
                  icon="mdi-trash-can-outline"
                  variant="text"
                  color="error"
                  size="small"
                  :aria-label="
                    $t('components.profile.settings.aiProviders.removeProvider', {
                      name: providerName(provider),
                    })
                  "
                  @click="openRemoveDialog(provider)"
                />
              </div>
            </v-card-text>
          </v-card>
        </div>
        <v-alert v-else type="info" variant="tonal">
          {{ $t('components.profile.settings.aiProviders.emptyState') }}
        </v-alert>
      </div>
    </template>
  </alex-custom-card>

  <v-dialog v-model="formDialogOpen" max-width="640">
    <v-card>
      <v-card-title>
        {{
          editingId === null
            ? $t('components.profile.settings.aiProviders.addProvider')
            : $t('components.profile.settings.aiProviders.editTitle')
        }}
      </v-card-title>
      <v-form @submit.prevent="saveProvider">
        <v-card-text class="d-flex flex-column ga-3">
          <v-select
            v-model="form.type"
            :items="providerOptions"
            item-title="title"
            item-value="value"
            :label="$t('components.profile.settings.aiProviders.provider')"
            :aria-label="$t('components.profile.settings.aiProviders.provider')"
            :disabled="editingId !== null"
          />

          <v-text-field
            v-if="form.type === 'custom'"
            v-model="form.name"
            :label="$t('components.profile.settings.aiProviders.customName')"
            required
          />

          <v-text-field
            v-model="form.model"
            :label="$t('components.profile.settings.aiProviders.model')"
            :placeholder="$t('components.profile.settings.aiProviders.modelPlaceholder')"
            required
          />

          <v-text-field
            v-if="form.type === 'local' || form.type === 'custom'"
            v-model="form.endpoint"
            :label="$t('components.profile.settings.aiProviders.endpoint')"
            :placeholder="$t('components.profile.settings.aiProviders.endpointPlaceholder')"
            required
          />

          <v-text-field
            v-if="form.type !== 'local'"
            v-model="form.credential"
            type="password"
            autocomplete="new-password"
            :label="$t('components.profile.settings.aiProviders.credential')"
            :placeholder="
              editingId !== null && editingProvider?.credential
                ? $t('components.profile.settings.aiProviders.credentialKeepHint')
                : $t('components.profile.settings.aiProviders.credentialPlaceholder')
            "
            :hint="form.type === 'custom' ? $t('components.profile.settings.aiProviders.credentialOptional') : ''"
            persistent-hint
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="closeFormDialog">
            {{ $t('components.profile.settings.aiProviders.cancel') }}
          </v-btn>
          <v-btn color="primary" type="submit" :disabled="!isFormValid">
            {{ $t('components.profile.settings.aiProviders.save') }}
          </v-btn>
        </v-card-actions>
      </v-form>
    </v-card>
  </v-dialog>

  <v-dialog v-model="removeDialogOpen" max-width="480">
    <v-card>
      <v-card-title>{{ $t('components.profile.settings.aiProviders.removeTitle') }}</v-card-title>
      <v-card-text>
        {{
          $t('components.profile.settings.aiProviders.removeConfirmation', {
            name: pendingRemoval ? providerName(pendingRemoval) : '',
          })
        }}
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="removeDialogOpen = false">
          {{ $t('components.profile.settings.aiProviders.cancel') }}
        </v-btn>
        <v-btn color="error" @click="confirmRemoveProvider">
          {{ $t('components.profile.settings.aiProviders.remove') }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAiProviders, type AiProviderConfig, type AiProviderType } from '~/composables/useAiProviders';

interface ProviderForm {
  type: AiProviderType;
  name: string;
  model: string;
  endpoint: string;
  credential: string;
}

const props = defineProps<{ userId: number }>();
const { t } = useI18n();
const { providers, addProvider, updateProvider, removeProvider, markConnected } = useAiProviders(props.userId);

const providerOptions = computed(() => [
  { title: t('components.profile.settings.aiProviders.providerNames.gemini'), value: 'gemini' },
  { title: t('components.profile.settings.aiProviders.providerNames.copilot'), value: 'copilot' },
  { title: t('components.profile.settings.aiProviders.providerNames.grok'), value: 'grok' },
  { title: t('components.profile.settings.aiProviders.providerNames.claude'), value: 'claude' },
  { title: t('components.profile.settings.aiProviders.providerNames.local'), value: 'local' },
  { title: t('components.profile.settings.aiProviders.providerNames.custom'), value: 'custom' },
]);

const formDialogOpen = ref(false);
const removeDialogOpen = ref(false);
const editingId = ref<number | null>(null);
const removingId = ref<number | null>(null);

const form = ref<ProviderForm>({
  type: 'gemini',
  name: '',
  model: '',
  endpoint: '',
  credential: '',
});

const editingProvider = computed(() => providers.value.find((provider) => provider.id === editingId.value));
const pendingRemoval = computed(() => providers.value.find((provider) => provider.id === removingId.value));

const isFormValid = computed(() => {
  const hasRequiredName = form.value.type !== 'custom' || !!form.value.name.trim();
  const hasRequiredEndpoint =
    (form.value.type !== 'local' && form.value.type !== 'custom') || !!form.value.endpoint.trim();
  const hasRequiredCredential =
    !['gemini', 'copilot', 'grok', 'claude'].includes(form.value.type) ||
    !!form.value.credential.trim() ||
    !!editingProvider.value?.credential;

  return !!form.value.model.trim() && hasRequiredName && hasRequiredEndpoint && hasRequiredCredential;
});

const providerName = (provider: AiProviderConfig) => {
  if (provider.type === 'custom') {
    return provider.name;
  }

  return t(`components.profile.settings.aiProviders.providerNames.${provider.type}`);
};

const openCreateDialog = () => {
  editingId.value = null;
  form.value = { type: 'gemini', name: '', model: '', endpoint: '', credential: '' };
  formDialogOpen.value = true;
};

const openEditDialog = (provider: AiProviderConfig) => {
  editingId.value = provider.id;
  form.value = {
    type: provider.type,
    name: provider.name,
    model: provider.model,
    endpoint: provider.endpoint,
    credential: '',
  };
  formDialogOpen.value = true;
};

const closeFormDialog = () => {
  formDialogOpen.value = false;
  editingId.value = null;
};

const saveProvider = () => {
  if (!isFormValid.value) {
    return;
  }

  const previous = editingProvider.value;
  const provider = {
    type: form.value.type,
    name: form.value.type === 'custom' ? form.value.name.trim() : '',
    model: form.value.model.trim(),
    endpoint: form.value.endpoint.trim(),
    credential: form.value.credential || previous?.credential || '',
  };

  if (previous) {
    updateProvider(previous.id, { ...provider, status: 'not-tested' });
  } else {
    addProvider(provider);
  }

  closeFormDialog();
};

const testProvider = (provider: AiProviderConfig) => {
  markConnected(provider.id);
};

const openRemoveDialog = (provider: AiProviderConfig) => {
  removingId.value = provider.id;
  removeDialogOpen.value = true;
};

const confirmRemoveProvider = () => {
  if (removingId.value === null) {
    return;
  }

  removeProvider(removingId.value);
  removingId.value = null;
  removeDialogOpen.value = false;
};
</script>
