import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { packModels, splitRapier } from './tools/bundle.mjs'

export default defineConfig({
  plugins: [react(), splitRapier(), packModels()],
  test: { include: ['tests/**/*.test.ts'] },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'rapier', test: /node_modules\/@dimforge\// },
            { name: 'three', test: /node_modules\/three\// },
          ],
        },
      },
    },
  },
})
