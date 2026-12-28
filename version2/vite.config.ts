import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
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
