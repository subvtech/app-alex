export interface TrailReference {
  name: string;
  type: string;
  size: number;
  content?: string;
}

export interface GeneratedTrailStage {
  title: string;
  objective: string;
  activity: string;
  resources: string;
  durationMinutes: number;
}

export interface GeneratedTrailPreview {
  title: string;
  description: string;
  objective: string;
  audience: string;
  stages: GeneratedTrailStage[];
}

interface ProviderPayload {
  type: 'gemini' | 'copilot' | 'grok' | 'claude' | 'local' | 'custom';
  model: string;
  endpoint: string;
}

export const useTrailGeneration = () => {
  const isGenerating = ref(false);

  const generate = async (params: {
    planId: number;
    providerId: number;
    provider: ProviderPayload;
    prompt: string;
    references?: TrailReference[];
  }): Promise<GeneratedTrailPreview | null> => {
    isGenerating.value = true;
    try {
      return await $fetch<GeneratedTrailPreview>('/api/trails/generate', {
        method: 'POST',
        body: { ...params, mode: 'generate' },
      });
    } finally {
      isGenerating.value = false;
    }
  };

  const refine = async (params: {
    planId: number;
    providerId: number;
    provider: ProviderPayload;
    instructions: string;
    currentPreview: GeneratedTrailPreview;
    references?: TrailReference[];
  }): Promise<GeneratedTrailPreview | null> => {
    isGenerating.value = true;
    try {
      return await $fetch<GeneratedTrailPreview>('/api/trails/generate', {
        method: 'POST',
        body: { ...params, mode: 'refine' },
      });
    } finally {
      isGenerating.value = false;
    }
  };

  return { isGenerating, generate, refine };
};
