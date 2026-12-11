declare global {
  interface Window {
    VLibras?: {
      Widget: new (url: string) => unknown;
    };
  }
}

const VLibrAS_SCRIPT_ID = 'vlibras-plugin';
const VLibrAS_SCRIPT_URL = 'https://vlibras.gov.br/app/vlibras-plugin.js';
const VLibrAS_APP_URL = 'https://vlibras.gov.br/app';
const VLibrAS_LOADED_ATTRIBUTE = 'data-vlibras-loaded';

function initializeVlibras() {
  if (!window.VLibras?.Widget) {
    console.error('Não foi possível inicializar o VLibras.');
    return;
  }

  new window.VLibras.Widget(VLibrAS_APP_URL);
}

function loadVlibras() {
  if (window.VLibras?.Widget) {
    initializeVlibras();
    return;
  }

  const existingScript = document.getElementById(VLibrAS_SCRIPT_ID);

  if (existingScript) {
    if (existingScript.hasAttribute(VLibrAS_LOADED_ATTRIBUTE)) {
      initializeVlibras();
      return;
    }

    existingScript.addEventListener('load', initializeVlibras, { once: true });
    existingScript.addEventListener(
      'error',
      () => console.error('Não foi possível carregar o plugin do VLibras.'),
      { once: true },
    );
    return;
  }

  const script = document.createElement('script');
  script.id = VLibrAS_SCRIPT_ID;
  script.src = VLibrAS_SCRIPT_URL;
  script.async = true;
  script.addEventListener(
    'load',
    () => {
      script.setAttribute(VLibrAS_LOADED_ATTRIBUTE, 'true');
      initializeVlibras();
    },
    { once: true },
  );
  script.addEventListener(
    'error',
    () => console.error('Não foi possível carregar o plugin do VLibras.'),
    { once: true },
  );
  document.head.appendChild(script);
}

export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.hook('app:mounted', loadVlibras);
});
