import { readFileSync } from 'node:fs'
import path from 'node:path'
import { build, defineConfig } from 'vite'
import { directions } from './src/room/directions.js'

const root = import.meta.dirname
const read = (file) => readFileSync(path.join(root, file), 'utf8')

/** Files made from the same code that draws the room, so that they are always right. */
const files = {
  '/directions.md': () =>
    directions({
      text: read('src/room/directions.md'),
      check:
        'If you can run code, download `check-character.mjs` from the site that these directions came from, run `node check-character.mjs your-file.json`, and fix everything under "Fix these". Read everything under "Look at these". If you cannot run code, the room says what is wrong when the file is opened.',
      compare:
        'Ask your owner to open the file in the room (**Character**, then **Open a file**) and send you the picture from **Save picture sheet**.',
    }),
  '/check-character.mjs': async () => {
    const { output } = await build({
      root,
      configFile: false,
      logLevel: 'error',
      publicDir: false,
      ssr: { noExternal: true, target: 'node' },
      build: { ssr: 'src/check.js', write: false, minify: true },
    })
    return output[0].code
  },
  '/notices.md': () => read('THIRD_PARTY_NOTICES.md'),
}

const extraFiles = {
  name: 'extra-files',
  configureServer(server) {
    server.middlewares.use(async (request, response, next) => {
      const make = files[request.url]
      if (!make) return next()
      response.setHeader('Content-Type', 'text/plain; charset=utf-8')
      response.end(await make())
    })
  },
  async generateBundle() {
    for (const [name, make] of Object.entries(files)) {
      this.emitFile({ type: 'asset', fileName: name.slice(1), source: await make() })
    }
  },
}

export default defineConfig({
  root,
  plugins: [extraFiles],
  server: { port: 5174, strictPort: true },
  preview: { port: 4174, strictPort: true },
  worker: { format: 'es' },
  // Three.js is most of it, and nothing can be drawn without it.
  build: { chunkSizeWarningLimit: 900 },
})
