import { defineConfig } from 'vite';

const previewHost = '19390e197bc4819198c21c291bc8193e--3000--preview.chatgpt.site';

export default defineConfig({
  server: {
    host: '0.0.0.0',
    port: 3000,
    strictPort: true,
    allowedHosts: [previewHost],
  },
  preview: {
    host: '0.0.0.0',
    port: 3000,
    strictPort: true,
    allowedHosts: [previewHost],
  },
});
