import { defineConfig } from 'vitest/config'
import { packModels, splitRapier } from './tools/bundle.mjs'

export default defineConfig({
  plugins: [splitRapier(), packModels()],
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
