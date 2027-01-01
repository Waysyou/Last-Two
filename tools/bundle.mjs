/** A single, portable page. Runtime has no CDN or server dependencies. */
import { build, transform } from 'esbuild'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'

process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const utf8 = (filename) => readFile(filename, 'utf8')
const asData = async (filename, mime) =>
  'data:' + mime + ';base64,' + (await readFile(filename)).toString('base64')
const champions = JSON.parse(await utf8('web/data/champions.json'))
const images = Object.fromEntries(
  await Promise.all(
    champions.map(async ({ id }) => [id, await asData('web/icons/' + id + '.png', 'image/png')]),
  ),
)
const modules = [
  'react',
  'react-dom',
  'scheduler',
  'lucide-react',
  '@fontsource-variable/inter',
  '@fontsource-variable/jetbrains-mono',
]
const credits =
  (await utf8('LICENSE')) +
  '\n\n' +
  (await utf8('THIRD_PARTY.md')) +
  '\n\n' +
  (
    await Promise.all(
      modules.map(
        async (name) => '==== ' + name + ' ====\n' + (await utf8('node_modules/' + name + '/LICENSE')),
      ),
    )
  ).join('\n')
const fonts = [
  ['Inter', '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2', '100 900'],
  [
    'JetBrains Mono',
    '@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2',
    '100 800',
  ],
]
let style = ''
for (const [name, file, weight] of fonts)
  style +=
    '@font-face{font-family:"' +
    name +
    '";font-display:swap;font-weight:' +
    weight +
    ';src:url("' +
    (await asData('node_modules/' + file, 'font/woff2')) +
    '") format("woff2")}\n'
const css = (
  await Promise.all(
    ['base', 'draft', 'analysis', 'responsive','focus', 'paper'].map((view) => utf8('src/' + view + '.css')),
  )
).join('\n')
const min = await transform(css, { loader: 'css', minify: true, target: 'es2022' })
if (min.warnings.length) throw Error(JSON.stringify(min.warnings))
style += min.code
const bundle = await build({
  entryPoints: ['src/App.tsx'],
  bundle: true,
  write: false,
  minify: true,
  target: 'es2022',
  format: 'iife',
  legalComments: 'inline',
  define: { 'process.env.NODE_ENV': '"production"' },
})
if (bundle.warnings.length) throw Error(JSON.stringify(bundle.warnings))
const source = ('window.LT_ICONS=' + JSON.stringify(images) + ';\n' + bundle.outputFiles[0].text)
  .replace(/<\/script/gi, '<\\/script')
  .replace(/\r\n/g, '\n')
const hash = createHash('sha256').update(source).digest('base64')
const icon =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" rx="8" fill="#151618"/><path fill="#69dfbd" d="M3 7h17l-5 7H8L3 7zm9 10h10L11 32H2l10-15zM26 7h11L19 32H9L26 7z"/><path fill="#fff" d="M26 24h11l-6 8H20l6-8z"/></svg>',
  )
const html = `<!doctype html><html lang="en"><head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0e0f10">
<meta name="description" content="Rehearse a full Fearless series, test the final two picks and trace each assumption back to the draft.">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'; script-src 'sha256-${hash}'; base-uri 'none'; form-action 'none'">
<title>Last Two · Fearless Draft Room</title>
<link rel="icon" href="${icon}"><style>${style}</style></head>
<body><div id="root"><noscript>Please enable JavaScript to run Last Two. 请允许 JavaScript 以使用战术室。</noscript></div>
<script>${source}</script>
<!-- Third party software and fonts
${credits.replaceAll('--', '- -')}
-->
</body></html>`
await Promise.all(['dist', 'release'].map((folder) => mkdir(folder, { recursive: true })))
await Promise.all([
  writeFile('dist/index.html', html),
  writeFile('release/Last-Two.html', html),
  writeFile('dist/THIRD-PARTY-LICENSES.txt', credits),
])
console.log(
  'Built ' +
    Object.keys(images).length +
    ' portraits, ' +
    (Buffer.byteLength(html) / 1048576).toFixed(2) +
    ' MiB · dist/index.html + release/Last-Two.html',
)
