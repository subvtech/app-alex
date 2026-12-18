// @vitest-environment happy-dom
import enSettings from '@/assets/locales/en/components/profile/settings.json';
import ptSettings from '@/assets/locales/pt/components/profile/settings.json';
import AiProviders from '@/components/alex/profile/settings/AiProviders.vue';
import { vuetify } from '@/plugins/vuetify';
import { fireEvent, render, screen } from '@testing-library/vue';
import { beforeEach, describe, expect, it } from 'vitest';
import { createI18n } from 'vue-i18n';

describe('AiProviders', () => {
  let nextUserId = 100;

  const i18n = createI18n({
    messages: {
      pt: { components: { profile: { settings: ptSettings } } },
      en: { components: { profile: { settings: enSettings } } },
    },
    locale: 'pt',
    legacy: false,
    missingWarn: false,
    globalInjection: true,
  });

  const renderComponent = () =>
    render(AiProviders, {
      props: { userId: nextUserId++ },
      global: {
        plugins: [vuetify, i18n],
      },
    });

  beforeEach(() => {
    i18n.global.locale.value = 'pt';
  });

  it('renders the provider settings', () => {
    renderComponent();

    expect(screen.getByText(ptSettings.aiProviders.title)).toBeTruthy();
    expect(screen.getByText(ptSettings.aiProviders.description)).toBeTruthy();
    expect(screen.getByText(ptSettings.aiProviders.providerNames.gemini)).toBeTruthy();
  });

  it('updates the provider connection status when tested', async () => {
    renderComponent();

    await fireEvent.click(screen.getByRole('button', { name: ptSettings.aiProviders.testConnection }));

    expect(screen.getByText(ptSettings.aiProviders.status.connected)).toBeTruthy();
  });

  it('adds a provider using mock state', async () => {
    renderComponent();

    await fireEvent.click(screen.getByRole('button', { name: ptSettings.aiProviders.addProvider }));
    await fireEvent.update(screen.getByLabelText(ptSettings.aiProviders.model), 'modelo-gemini-demo');
    await fireEvent.update(screen.getByLabelText(ptSettings.aiProviders.credential), 'fake-key');
    await fireEvent.click(screen.getByRole('button', { name: ptSettings.aiProviders.save }));

    expect(screen.getByText('modelo-gemini-demo')).toBeTruthy();
    expect(screen.queryByText('fake-key')).toBeNull();
  });

  it('requires confirmation before removing a provider', async () => {
    renderComponent();

    await fireEvent.click(
      screen.getByRole('button', {
        name: ptSettings.aiProviders.removeProvider.replace('{name}', ptSettings.aiProviders.providerNames.gemini),
      }),
    );
    expect(screen.getByText(ptSettings.aiProviders.removeTitle)).toBeTruthy();

    await fireEvent.click(screen.getByRole('button', { name: ptSettings.aiProviders.remove, exact: true }));

    expect(screen.getByText(ptSettings.aiProviders.emptyState)).toBeTruthy();
  });
});
