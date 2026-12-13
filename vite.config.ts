import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three-math-scene', test: /three\.core\.js/ },
            { name: 'three-webgl', test: /three\.module\.js/ },
          ],
        },
      },
    },
  },
})
