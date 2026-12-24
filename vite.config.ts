import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // The repository name, for GitHub Pages.
  base: '/hople/',
  plugins: [react()],
  // The kit ships source, so its peers must resolve to one copy.
  resolve: { dedupe: ['react', 'react-dom', '@mantine/core'] },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    server: {
      deps: {
        inline: [/minigame-kit/, /react-confetti-explosion/, /react-snowfall/],
      },
    },
  },
});
