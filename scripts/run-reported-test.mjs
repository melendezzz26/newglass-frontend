#!/usr/bin/env node
// Ejecuta un tipo de prueba del frontend y deja su evidencia en tests/reportes/<tipo>/.
//
//   npm run test:report -- unitarias     node --test (tests/unit)
//   npm run test:report -- componentes   Vitest (tests/component)
//   npm run test:report -- lint          ESLint
//   npm run test:report -- e2e           Playwright (levanta backend y frontend locales)
//
// Escribe <tipo>-report.md, <tipo>-report.json y <tipo>-latest.pdf con la fecha (hora de Lima),
// el comando, los conteos y el detalle por archivo. Los números salen solo de los reportes JUnit o
// JSON de cada herramienta; si algo no se pudo ejecutar, el reporte lo dice. La captura de la
// terminal (<tipo>-terminal.png) la agrega la persona que ejecutó la prueba.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const REPORTS = path.join(ROOT, 'tests', 'reportes')
const bin = (...parts) => path.join(ROOT, 'node_modules', ...parts)

const TYPES = {
  unitarias: {
    title: 'Pruebas unitarias del frontend',
    description: 'Modelos y reglas de la interfaz probados de forma aislada con node --test: geometría, '
      + 'importación CSV, progreso de optimización y validaciones.',
    // node --test no anota el archivo en JUnit: se ejecuta archivo por archivo para conservarlo.
    perFile: () => fs.readdirSync(path.join(ROOT, 'tests', 'unit')).filter((name) => name.endsWith('.test.js')).sort()
      .map((name) => `tests/unit/${name}`),
    command: (junit, file) => [process.execPath, ['--test', '--test-reporter=dot', '--test-reporter-destination=stdout',
      '--test-reporter=junit', `--test-reporter-destination=${junit}`, file]],
    shown: 'node --test tests/unit/*.test.js',
  },
  componentes: {
    title: 'Pruebas de componentes del frontend',
    description: 'Pantallas y componentes de React renderizados con Vitest y Testing Library: formularios, '
      + 'tablas, diálogos, accesibilidad y mensajes de error.',
    command: (junit) => [process.execPath, [bin('vitest', 'vitest.mjs'), 'run', '--reporter=default',
      '--reporter=junit', `--outputFile.junit=${junit}`]],
    shown: 'npx vitest run',
  },
  e2e: {
    title: 'Pruebas E2E del frontend (Playwright)',
    description: 'Flujos completos en un navegador real contra un backend local con PostgreSQL: pedidos, '
      + 'clientes, inventario, optimización y confirmación. Ver las fichas en tests/e2e/docs/.',
    command: () => [process.execPath, [bin('@playwright', 'test', 'cli.js'), 'test', '--reporter=list,junit',
      '--trace', 'off']],
    env: (junit) => ({ PLAYWRIGHT_JUNIT_OUTPUT_NAME: junit }),
    shown: 'npx playwright test',
  },
  lint: {
    title: 'Análisis estático del frontend (ESLint)',
    description: 'ESLint revisa todo el código del frontend con las reglas de React y de hooks del proyecto.',
    shown: 'npx eslint .',
  },
}

const lima = () => {
  const date = new Date(Date.now() - 5 * 3600 * 1000)
  return `${date.toISOString().slice(0, 19).replace('T', ' ')} (hora de Lima)`
}

const environment = () => ({
  sistema: `${os.type()} ${os.release()}`,
  node: process.version,
  cpus: os.cpus().length,
})

function run(executable, args, extraEnv = {}) {
  console.log(`\n$ ${path.basename(executable)} ${args.join(' ')}`)
  const started = performance.now()
  const result = spawnSync(executable, args, { cwd: ROOT, stdio: 'inherit', env: { ...process.env, ...extraEnv } })
  return { code: result.status, seconds: (performance.now() - started) / 1000, error: result.error }
}

const attr = (text, name) => {
  const match = text.match(new RegExp(`\\s${name}="([^"]*)"`))
  return match ? decodeXml(match[1]) : ''
}
const decodeXml = (value) => value.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&apos;/g, "'").replace(/&#10;/g, ' ').replace(/&amp;/g, '&')

function readJunit(file) {
  if (!fs.existsSync(file)) return []
  const xml = fs.readFileSync(file, 'utf8')
  const cases = []
  const suiteRegex = /<testsuite\b([^>]*)>([\s\S]*?)<\/testsuite>/g
  let suite
  const blocks = []
  while ((suite = suiteRegex.exec(xml))) blocks.push([suite[1], suite[2]])
  if (!blocks.length) blocks.push(['', xml])
  for (const [suiteAttrs, body] of blocks) {
    const caseRegex = /<testcase\b([^>]*?)(\/>|>([\s\S]*?)<\/testcase>)/g
    let match
    while ((match = caseRegex.exec(body))) {
      const attrs = match[1]
      const inner = match[3] || ''
      let estado = 'aprobada'
      let mensaje = ''
      const failure = inner.match(/<(failure|error)\b([^>]*)/)
      if (failure) {
        estado = failure[1] === 'error' ? 'error' : 'fallida'
        mensaje = attr(failure[2], 'message').split('\n')[0].slice(0, 300)
      } else if (/<skipped\b/.test(inner)) {
        estado = 'omitida'
      }
      const archivo = (attr(attrs, 'file') || attr(suiteAttrs, 'file') || attr(attrs, 'classname')
        || attr(suiteAttrs, 'name')).replace(ROOT + path.sep, '').replaceAll('\\', '/')
      cases.push({ archivo, prueba: attr(attrs, 'name'), estado, segundos: Number(attr(attrs, 'time') || 0), mensaje })
    }
  }
  return cases
}

function count(cases) {
  const by = (estado) => cases.filter((item) => item.estado === estado).length
  return { total: cases.length, aprobadas: by('aprobada'), fallidas: by('fallida'), errores: by('error'), omitidas: by('omitida') }
}

function runJunitType(type) {
  const definition = TYPES[type]
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'newglass-'))
  const result = { code: 0, seconds: 0 }
  const cases = []
  for (const [index, file] of (definition.perFile ? definition.perFile() : [null]).entries()) {
    const junit = path.join(temp, `${type}-${index}.xml`)
    const [executable, args] = definition.command(junit, file)
    const partial = run(executable, args, definition.env ? definition.env(junit) : {})
    result.code = result.code || partial.code
    result.seconds += partial.seconds
    cases.push(...readJunit(junit).map((item) => (file ? { ...item, archivo: file } : item)))
  }
  const files = new Map()
  for (const item of cases) {
    if (!files.has(item.archivo)) files.set(item.archivo, [])
    files.get(item.archivo).push(item)
  }
  const resumen = { ...count(cases), duracion_s: Number(result.seconds.toFixed(1)) }
  const notas = []
  if (!cases.length) notas.push(`No se obtuvieron resultados (código de salida ${result.code}). Revisa la terminal.`)
  return {
    tipo: type, titulo: definition.title, descripcion: definition.description,
    estado: !cases.length ? 'NO EJECUTADO' : resumen.fallidas || resumen.errores ? 'CON FALLOS' : 'APROBADO',
    comandos: [definition.shown], codigo_salida: result.code, notas, resumen,
    archivos: [...files.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([archivo, list]) => ({
      archivo, ...count(list), segundos: Number(list.reduce((sum, item) => sum + item.segundos, 0).toFixed(2)),
    })),
    fallos: cases.filter((item) => item.estado === 'fallida' || item.estado === 'error'),
  }
}

function runLint() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'newglass-'))
  const output = path.join(temp, 'eslint.json')
  const result = run(process.execPath, [bin('eslint', 'bin', 'eslint.js'), '.', '-f', 'json', '-o', output])
  run(process.execPath, [bin('eslint', 'bin', 'eslint.js'), '.'])
  const definition = TYPES.lint
  if (!fs.existsSync(output)) {
    return { tipo: 'lint', titulo: definition.title, descripcion: definition.description, estado: 'NO EJECUTADO',
      comandos: [definition.shown], notas: [`ESLint terminó con código ${result.code} sin resultados.`], resumen: {} }
  }
  const files = JSON.parse(fs.readFileSync(output, 'utf8'))
  const errores = files.reduce((sum, file) => sum + file.errorCount, 0)
  const avisos = files.reduce((sum, file) => sum + file.warningCount, 0)
  const problemas = files.flatMap((file) => file.messages.map((message) => ({
    archivo: `${path.relative(ROOT, file.filePath).replaceAll('\\', '/')}:${message.line}`,
    regla: message.ruleId || '-', severidad: message.severity === 2 ? 'error' : 'aviso', mensaje: message.message,
  })))
  return {
    tipo: 'lint', titulo: definition.title, descripcion: definition.description,
    estado: errores ? 'CON FALLOS' : 'APROBADO', comandos: [definition.shown], notas: [],
    resumen: { archivos_revisados: files.length, errores, avisos, duracion_s: Number(result.seconds.toFixed(1)) },
    problemas,
  }
}

function summaryLine(report) {
  const r = report.resumen || {}
  if ('aprobadas' in r) {
    return `${r.aprobadas}/${r.total} aprobadas; ${r.fallidas} fallidas; ${r.errores} con error; `
      + `${r.omitidas} omitidas; ${r.duracion_s} s`
  }
  if ('errores' in r) return `${r.errores} errores y ${r.avisos} avisos en ${r.archivos_revisados} archivos`
  return (report.notas || []).join(' ') || 'Sin datos.'
}

function markdown(report) {
  const lines = [`# ${report.titulo}`, '', report.descripcion, '',
    `- **Fecha de ejecución:** ${report.fecha}`,
    `- **Estado:** ${report.estado}`,
    `- **Resultado:** ${summaryLine(report)}`,
    `- **Entorno:** ${report.entorno.sistema}, Node ${report.entorno.node}, ${report.entorno.cpus} CPU`,
    `- **PDF:** \`${report.tipo}-latest.pdf\` · **Captura de la terminal:** \`${report.tipo}-terminal.png\``,
    '', '## Comando', '', ...report.comandos.map((command) => `\`\`\`\n${command}\n\`\`\``)]
  for (const note of report.notas || []) lines.push('', `> ${note}`)
  if (report.archivos) {
    lines.push('', '## Resultado por archivo', '', '| Archivo | Total | Aprobadas | Fallidas | Omitidas | Segundos |',
      '|---|---:|---:|---:|---:|---:|',
      ...report.archivos.map((a) => `| \`${a.archivo}\` | ${a.total} | ${a.aprobadas} | ${a.fallidas + a.errores} | `
        + `${a.omitidas} | ${a.segundos} |`),
      '', '## Pruebas fallidas', '',
      ...(report.fallos.length ? report.fallos.map((f) => `- \`${f.archivo}\` — ${f.prueba}: ${f.mensaje}`) : ['Ninguna.']))
  }
  if (report.problemas) {
    lines.push('', '## Problemas encontrados', '',
      ...(report.problemas.length
        ? ['| Ubicación | Regla | Severidad | Mensaje |', '|---|---|---|---|',
          ...report.problemas.map((p) => `| \`${p.archivo}\` | ${p.regla} | ${p.severidad} | ${p.mensaje} |`)]
        : ['Ninguno.']))
  }
  return `${lines.join('\n')}\n`
}

const escapeHtml = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function html(report) {
  const color = { APROBADO: '#047857', 'CON FALLOS': '#b91c1c' }[report.estado] || '#a16207'
  const rows = (headers, data) => `<table><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr>${data.map((row) =>
    `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`).join('')}</table>`
  let body = ''
  if (report.archivos) {
    body += `<h2>Resultado por archivo</h2>${rows(['Archivo', 'Total', 'Aprobadas', 'Fallidas', 'Omitidas', 'Seg.'],
      report.archivos.map((a) => [a.archivo, a.total, a.aprobadas, a.fallidas + a.errores, a.omitidas, a.segundos]))}`
    body += `<h2>Pruebas fallidas</h2>${report.fallos.length ? rows(['Archivo', 'Prueba', 'Mensaje'],
      report.fallos.map((f) => [f.archivo, f.prueba, f.mensaje])) : '<p>Ninguna.</p>'}`
  }
  if (report.problemas) {
    body += `<h2>Problemas encontrados</h2>${report.problemas.length ? rows(['Ubicación', 'Regla', 'Severidad', 'Mensaje'],
      report.problemas.map((p) => [p.archivo, p.regla, p.severidad, p.mensaje])) : '<p>Ninguno.</p>'}`
  }
  return `<!DOCTYPE html><html lang="es"><meta charset="utf-8"><title>${escapeHtml(report.titulo)}</title><style>
body{font-family:Arial,Helvetica,sans-serif;color:#172033;margin:0;font-size:12px}h1{font-size:22px;margin:0 0 6px}
h2{font-size:15px;color:#1d4ed8;border-bottom:1px solid #dde3ea;padding-bottom:4px;margin-top:22px}
p.lead{color:#5b6472;margin:0 0 14px}dl{display:grid;grid-template-columns:130px 1fr;gap:4px 10px;margin:0}
dt{font-weight:bold}dd{margin:0}.estado{font-size:16px;font-weight:bold;color:${color};margin:12px 0}
table{border-collapse:collapse;width:100%;font-size:10.5px}th,td{border-bottom:1px solid #e5e9ef;padding:4px 6px;text-align:left;vertical-align:top}
th{background:#f3f5f8}td:first-child{word-break:break-all}code{font-family:Consolas,monospace}</style>
<h1>${escapeHtml(report.titulo)}</h1><p class="lead">${escapeHtml(report.descripcion)}</p>
<h2>Ejecución</h2><dl><dt>Fecha</dt><dd>${report.fecha}</dd><dt>Resultado</dt><dd>${escapeHtml(summaryLine(report))}</dd>
<dt>Entorno</dt><dd>${escapeHtml(`${report.entorno.sistema}, Node ${report.entorno.node}, ${report.entorno.cpus} CPU`)}</dd>
${report.comandos.map((c) => `<dt>Comando</dt><dd><code>${escapeHtml(c)}</code></dd>`).join('')}</dl>
${(report.notas || []).map((n) => `<p>${escapeHtml(n)}</p>`).join('')}
<div class="estado">Estado final: ${report.estado}</div>${body}</html>`
}

async function writePdf(report, file) {
  try {
    const { chromium } = await import('@playwright/test')
    const browser = await chromium.launch()
    const page = await browser.newPage()
    await page.setContent(html(report), { waitUntil: 'load' })
    await page.pdf({
      path: file, format: 'Letter', margin: { top: '16mm', bottom: '16mm', left: '14mm', right: '14mm' },
      displayHeaderFooter: true, headerTemplate: '<span></span>',
      footerTemplate: `<div style="font-size:8px;color:#6b7280;width:100%;padding:0 14mm">NewGlass · ${escapeHtml(report.titulo)}
        · página <span class="pageNumber"></span> de <span class="totalPages"></span></div>`,
    })
    await browser.close()
    return null
  } catch (error) {
    return `No se pudo generar el PDF (${error.message.split('\n')[0]}). Ejecuta: npx playwright install chromium`
  }
}

async function main() {
  const type = process.argv[2]
  if (!TYPES[type]) {
    console.error(`Uso: npm run test:report -- <${Object.keys(TYPES).join(' | ')}>`)
    process.exit(2)
  }
  const report = type === 'lint' ? runLint() : runJunitType(type)
  report.fecha = lima()
  report.entorno = environment()
  const target = path.join(REPORTS, type)
  fs.mkdirSync(target, { recursive: true })
  const pdfNote = await writePdf(report, path.join(target, `${type}-latest.pdf`))
  if (pdfNote) report.notas = [...(report.notas || []), pdfNote]
  fs.writeFileSync(path.join(target, `${type}-report.json`), `${JSON.stringify(report, null, 2)}\n`)
  fs.writeFileSync(path.join(target, `${type}-report.md`), markdown(report))
  const line = '='.repeat(72)
  console.log(`\n${line}\n ${report.titulo}\n Fecha:     ${report.fecha}\n Estado:    ${report.estado}`)
  console.log(` Resultado: ${summaryLine(report)}`)
  console.log(` Evidencia: tests/reportes/${type}/${type}-report.md / .json / -latest.pdf\n${line}`)
  process.exit(report.estado === 'APROBADO' ? 0 : 1)
}

main()
