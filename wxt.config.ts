import { defineConfig } from 'wxt';

// Reference: https://wxt.dev/api/config.html
export default defineConfig({
  webExt: {
    chromiumArgs: ['--user-data-dir=./.wxt/chrome-data'],
    // Persistent profile: Retains claude.ai cookies across dev restarts.
    // First run requires establishing Developer mode in chrome://extensions.
  },
  manifest: {
    name: 'ILUMEO · Monitor de Tokens Claude',
    // 132-char limit for CWS short description.
    description: 'Veja tokens, custo e uso de contexto ao vivo no claude.ai. Tudo é calculado localmente. Nenhum dado sai do seu navegador.',
    homepage_url: 'https://getsaar.com',
    permissions: ['storage', 'tabs', 'alarms', 'unlimitedStorage', 'sidePanel'],
    content_security_policy: {
      extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'"
    },
    host_permissions: [],
    optional_host_permissions: ['https://claude.ai/*'],
    web_accessible_resources: [
      {
        resources: ['inject.js'],
        matches: ['https://claude.ai/*'],
      },
    ],
  },
});
