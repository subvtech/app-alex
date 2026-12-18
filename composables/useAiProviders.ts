import { ref, type Ref } from 'vue';

export type AiProviderType = 'gemini' | 'copilot' | 'grok' | 'claude' | 'local' | 'custom';
export type AiProviderStatus = 'not-tested' | 'connected';

export interface AiProviderConfig {
  id: number;
  type: AiProviderType;
  name: string;
  model: string;
  endpoint: string;
  credential: string;
  status: AiProviderStatus;
}

type NewAiProvider = Omit<AiProviderConfig, 'id' | 'status'>;

const providerStates = new Map<number, Ref<AiProviderConfig[]>>();

const createInitialProviders = (): AiProviderConfig[] => [
  {
    id: 1,
    type: 'gemini',
    name: '',
    model: 'gemini-2.5-flash',
    endpoint: '',
    credential: 'configured-credential',
    status: 'not-tested',
  },
];

export const useAiProviders = (userId: number) => {
  let providers = providerStates.get(userId);

  if (!providers) {
    providers = ref(createInitialProviders());
    providerStates.set(userId, providers);
  }

  const addProvider = (provider: NewAiProvider) => {
    const id = providers.value.reduce((maximum, item) => Math.max(maximum, item.id), 0) + 1;
    const newProvider: AiProviderConfig = { ...provider, id, status: 'not-tested' };
    providers.value.push(newProvider);
    return newProvider;
  };

  const updateProvider = (id: number, updates: Partial<Omit<AiProviderConfig, 'id'>>) => {
    providers.value = providers.value.map((provider) => (provider.id === id ? { ...provider, ...updates } : provider));
  };

  const removeProvider = (id: number) => {
    providers.value = providers.value.filter((provider) => provider.id !== id);
  };

  const markConnected = (id: number) => {
    updateProvider(id, { status: 'connected' });
  };

  return { providers, addProvider, updateProvider, removeProvider, markConnected };
};
