import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  site: 'https://photos.gomes.lol',
  output: 'server',
  adapter: cloudflare({
    imageService: 'passthrough',
    configPath: process.env.PHOTOS_WRANGLER_CONFIG,
  }),
  integrations: [react()],
  session: false,
  vite: {
    plugins: [tailwindcss()],
  },
});
