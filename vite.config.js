import { execSync } from 'node:child_process'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const commitDate = execSync('git log -1 --format=%cI', {
  encoding: 'utf8',
}).trim()
const [, month, day] = commitDate.slice(0, 10).split('-')
// Every live deployment, including a rerun, gets its own visible version.
const buildNumber = process.env.GITHUB_RUN_NUMBER
const revision = buildNumber
  ? `${buildNumber}.${process.env.GITHUB_RUN_ATTEMPT || '1'}`
  : execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim()
const appVersion = `${Number(day)}.${Number(month)}.${revision}`

export default defineConfig({
  base: '/Bruscles/',
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(appVersion),
  },
  plugins: [react()],
})
