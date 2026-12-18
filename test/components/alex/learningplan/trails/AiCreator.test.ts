// @vitest-environment happy-dom
import enSettings from '@/assets/locales/en/components/profile/settings.json';
import enTrails from '@/assets/locales/en/pages/trails.json';
import ptSettings from '@/assets/locales/pt/components/profile/settings.json';
import ptTrails from '@/assets/locales/pt/pages/trails.json';
import AiCreator from '@/components/alex/learningplan/trails/ai/Creator.vue';
import { useAiProviders } from '@/composables/useAiProviders';
import { useAiTrailMocks } from '@/composables/useAiTrailMocks';
import { vuetify } from '@/plugins/vuetify';
import { fireEvent, render, screen } from '@testing-library/vue';
import { beforeEach, describe, expect, it } from 'vitest';
import { createI18n } from 'vue-i18n';

describe('AiCreator', () => {
  let nextUserId = 1000;

  const i18n = createI18n({
    messages: {
      pt: {
        pages: { trails: ptTrails },
        components: { profile: { settings: ptSettings } },
      },
      en: {
        pages: { trails: enTrails },
        components: { profile: { settings: enSettings } },
      },
    },
    locale: 'pt',
    legacy: false,
    missingWarn: false,
    globalInjection: true,
  });

  const renderComponent = (userId = nextUserId++) =>
    render(AiCreator, {
      props: {
        planId: 25,
        userId,
        username: `teacher-${userId}`,
      },
      global: {
        plugins: [vuetify, i18n],
        stubs: {
          NuxtLink: true,
        },
      },
    });

  beforeEach(() => {
    i18n.global.locale.value = 'pt';
  });

  it('creates an editable trail proposal from the initial request', async () => {
    const userId = nextUserId++;
    renderComponent(userId);

    await fireEvent.update(screen.getByLabelText(ptTrails.ai.topic), 'Energia solar');
    await fireEvent.update(screen.getByLabelText(ptTrails.ai.initialRequest), 'Para estudantes do ensino médio');
    const reference = new File(['not uploaded'], 'guia.pdf', { type: 'application/pdf' });
    await fireEvent.change(screen.getByLabelText(ptTrails.ai.references), {
      target: { files: [reference] },
    });
    await fireEvent.click(screen.getByRole('button', { name: ptTrails.ai.send }));

    expect(await screen.findByText(ptTrails.ai.initialReply.replace('{topic}', 'Energia solar'))).toBeTruthy();

    const [draft] = useAiTrailMocks(userId).drafts.value;
    expect(draft.generated).toBe(true);
    expect(draft.stages).toHaveLength(3);
    expect(draft.messages[0].content).toContain('Para estudantes do ensino médio');
    expect(draft.references).toHaveLength(1);
    expect(draft.references[0]).toMatchObject({
      name: 'guia.pdf',
      size: reference.size,
      type: 'application/pdf',
    });
    expect(draft.references[0]).not.toHaveProperty('content');
  });

  it('applies a refinement and publishes the mock trail', async () => {
    const userId = nextUserId++;
    renderComponent(userId);

    await fireEvent.update(screen.getByLabelText(ptTrails.ai.topic), 'Energia solar');
    await fireEvent.update(screen.getByLabelText(ptTrails.ai.initialRequest), 'Trilha introdutória');
    await fireEvent.click(screen.getByRole('button', { name: ptTrails.ai.send }));
    await screen.findByText(ptTrails.ai.initialReply.replace('{topic}', 'Energia solar'));

    await fireEvent.update(screen.getByLabelText(ptTrails.ai.followUp), 'Adicione uma etapa prática');
    await fireEvent.click(screen.getByRole('button', { name: ptTrails.ai.send }));
    expect(await screen.findByText(ptTrails.ai.addStageReply)).toBeTruthy();

    const [draft] = useAiTrailMocks(userId).drafts.value;
    expect(draft.stages).toHaveLength(4);

    await fireEvent.click(screen.getByRole('button', { name: ptTrails.ai.publish }));
    expect(screen.getByText(ptTrails.ai.published)).toBeTruthy();
    expect(draft.status).toBe('published');
  });

  it('requires a configured provider before sending a request', () => {
    const userId = nextUserId++;
    useAiProviders(userId).removeProvider(1);
    renderComponent(userId);

    expect(screen.getByText(ptTrails.ai.noProviders)).toBeTruthy();
    expect((screen.getByRole('button', { name: ptTrails.ai.send }) as HTMLButtonElement).disabled).toBe(true);
  });
});
