import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const BASE = [
  "default-src 'none'",
  "img-src 'self' data: https:",
  "font-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "object-src 'none'",
  "frame-src 'none'",
];

/**
 * Injects the Content-Security-Policy meta tag.
 * Production is strict. Dev additionally allows Vite's inline react-refresh
 * preamble and its HMR websocket; those do not exist in the built app.
 */
function cspPlugin(): Plugin {
  return {
    name: 'openrouter-chat-csp',
    transformIndexHtml(html, ctx) {
      const dev = Boolean(ctx.server);
      const parts = [
        ...BASE,
        dev ? "script-src 'self' 'unsafe-inline'" : "script-src 'self'",
        "style-src 'self' 'unsafe-inline'",
        dev
          ? "connect-src 'self' https://openrouter.ai ws://localhost:* ws://127.0.0.1:*"
          : "connect-src 'self' https://openrouter.ai",
      ];
      return html.replace('__CSP__', parts.join('; '));
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), cspPlugin()],
  server: { host: '127.0.0.1', port: 5173 },
});
