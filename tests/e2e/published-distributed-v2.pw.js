import { test, expect } from '@playwright/test'
import { PAGES_BASE } from '../../config/staging.js'
import { api, loginApi, open, orderStates, setup, stock } from './optimizationRealSupport.js'

const route = '/api/optimization/comparisons-v2'
const engines = ['FF', 'BF', 'WF', 'HF', 'M5', 'M6-BS']
const browserOptions = { baseURL: `http://127.0.0.1:5173${PAGES_BASE}`, ignoreHTTPSErrors: true }
const isResponse = (method, path) => response =>
  response.request().method() === method && new URL(response.url()).pathname === path

async function command(request, name) {
  expect((await request.post(`${api}/__e2e__/distributed/${name}`)).status()).toBe(200)
}

async function loginPublished(page, credentials) {
  await page.goto('./')
  await page.getByLabel('Usuario', { exact: true }).fill(credentials.username)
  await page.getByLabel('Contraseña', { exact: true }).fill(credentials.password)
  await page.getByRole('button', { name: 'Ingresar', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Cerrar sesión', exact: true })).toBeVisible()
}

async function admit(page, order) {
  await expect(page.getByLabel('Métodos')).toHaveValue('comparison-v2')
  await expect(page.getByLabel('Métodos')).toBeDisabled()
  await page.getByRole('checkbox', { name: new RegExp(`Pedido #${order}\\b`) }).check()
  const response = page.waitForResponse(isResponse('POST', route), { timeout: 15_000 })
  await page.getByRole('button', { name: 'Comparar con los seis motores' }).click()
  return response
}

async function get(page, headers, id, suffix = '') {
  const response = await page.request.get(`${api}${route}/${id}${suffix}`, { headers })
  expect(response.status()).toBe(200)
  return response.json()
}

async function cancel(page, id) {
  await page.getByRole('button', { name: 'Cancelar optimización', exact: true }).click()
  const response = page.waitForResponse(isResponse('POST', `${route}/${id}/cancel`))
  await page.getByRole('dialog').or(page.getByRole('alertdialog'))
    .getByRole('button', { name: 'Solicitar cancelación' }).click()
  expect([200, 202]).toContain((await response).status())
  await expect(page.getByText(/Cancelación confirmada. Se verificó el cierre de procesos/)).toBeVisible()
}

test('Pages distributed-v2 with separated worker, queue, cancellation, recovery and inventory', async ({ page, browser }) => {
  const activeData = await setup(page, 'single')
  const waitingData = await setup(page, 'single')
  const activeStock = await stock(page, activeData)
  const waitingStock = await stock(page, waitingData)
  expect(activeData.runtime.version).toMatch(/^17\.12(?:\s|$)/)
  const admin = await browser.newContext(browserOptions)
  try {
    const adminPage = await admin.newPage()
    await loginPublished(adminPage, { username: 'A70000003', password: 'Admin-test-2026!' })
    await expect(adminPage.getByRole('button', { name: 'Administración', exact: true })).toBeVisible()
    await loginPublished(page, { username: 'O70000001', password: 'Orders-test-2026!' })
    await expect(page.getByRole('button', { name: 'Administración', exact: true })).toHaveCount(0)
    for (const [label, endpoint] of [
      ['Registro de pedidos', '/api/orders'],
      ['Gestión de inventario', '/api/inventory/planchas'],
    ]) {
      const read = page.waitForResponse(response => response.request().method() === 'GET'
        && new URL(response.url()).pathname === endpoint)
      await page.getByRole('button', { name: label, exact: true }).click()
      expect((await read).status()).toBe(200)
    }
    const operator = await loginApi(page.request, { username: 'O70000001', password: 'Orders-test-2026!' })
    expect((await page.request.get(`${api}/api/clients`, { headers: operator })).status()).toBe(200)
    expect((await page.request.get(`${api}/api/roles`, { headers: operator })).status()).toBe(403)
    await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click()

    await loginPublished(page, activeData.actors.all)
    await open(page)
    await command(page.request, 'closed')
    const denied = await admit(page, activeData.orders[0])
    expect(denied.status()).toBe(503)
    expect((await denied.json()).detail).toMatchObject({ code: 'OPTIMIZATION_ADMISSIONS_CLOSED', request_accepted: false })
    await expect(page.getByText(/Las nuevas optimizaciones están temporalmente suspendidas/)).toBeVisible()
    await command(page.request, 'open')
    // The previous client honors Retry-After. A new load also verifies that
    // a definitively rejected request left no job to recover.
    await page.reload()
    await open(page)
    await expect(page.locator('.comparison-job')).toHaveCount(0)
    const accepted = await admit(page, activeData.orders[0])
    expect(accepted.status()).toBe(201)
    const first = (await accepted.json()).comparison_id
    await expect.poll(async () => (await get(page, activeData.headers, first, '/queue')).state).toBe('WAITING')

    await command(page.request, `start?hold_order=${activeData.orders[0]}`)
    await expect.poll(async () => (await get(page, activeData.headers, first)).executions[0].dispatch_state)
      .toBe('RUNNING')
    await page.reload()
    await open(page)
    await expect(page.locator('.comparison-job')).toContainText(`#${first}`)
    await expect(page.locator('.comparison-job')).toContainText('Ejecutando')
    await expect.poll(async () => (await get(page, activeData.headers, first, '/queue')).state).toBe('RUNNING')

    await adminPage.getByRole('button', { name: 'Cerrar sesión', exact: true }).click()
    await loginPublished(adminPage, waitingData.actors.all)
    await open(adminPage)
    const queued = await admit(adminPage, waitingData.orders[0])
    expect(queued.status()).toBe(201)
    const second = (await queued.json()).comparison_id
    expect((await get(adminPage, waitingData.headers, second, '/queue')).state).toBe('WAITING')
    expect((await adminPage.request.get(`${api}${route}/${first}`, { headers: waitingData.headers })).status()).toBe(404)

    await cancel(adminPage, second)
    await cancel(page, first)
    expect(await orderStates(page, activeData)).toEqual(['PENDIENTE'])
    expect(await orderStates(adminPage, waitingData)).toEqual(['PENDIENTE'])
    expect(await stock(page, activeData)).toEqual(activeStock)
    expect(await stock(adminPage, waitingData)).toEqual(waitingStock)
    await command(page.request, 'resume')

    const finalData = await setup(page, 'single')
    const confirmationPage = await browser.newContext(browserOptions)
    try {
      const resultPage = await confirmationPage.newPage()
      await loginPublished(resultPage, finalData.actors.all)
      await open(resultPage)
      const last = await admit(resultPage, finalData.orders[0])
      expect(last.status()).toBe(201)
      const id = (await last.json()).comparison_id
      await expect.poll(async () => (await get(resultPage, finalData.headers, id)).terminal, { timeout: 45_000 }).toBe(true)
      const summary = await get(resultPage, finalData.headers, id)
      expect(summary.executions.map(execution => execution.method)).toEqual(engines)
      expect(summary.executions.every(execution => execution.complete)).toBe(true)
      await expect(resultPage.getByRole('tablist', { name: 'Motores y comparación' }).getByRole('tab')).toHaveCount(7)
      await resultPage.getByRole('tab', { name: 'Comparación', exact: true }).click()
      await resultPage.getByRole('radio', { name: 'Elegir First Fit', exact: true }).check()
      await resultPage.getByRole('button', { name: 'Confirmar distribución elegida' }).click()
      const confirmation = resultPage.waitForResponse(isResponse('POST', `${route}/${id}/confirm`))
      await resultPage.getByRole('alertdialog').getByRole('button', { name: 'Confirmar corte', exact: true }).click()
      const confirmed = await confirmation
      expect(confirmed.status()).toBe(200)
      const retry = await resultPage.request.post(`${api}${route}/${id}/confirm`, {
        data: confirmed.request().postDataJSON(),
        headers: { ...finalData.headers, 'Idempotency-Key': confirmed.request().headers()['idempotency-key'] },
      })
      expect(retry.status()).toBe(200)
      expect(await retry.json()).toEqual(await confirmed.json())
      expect(await orderStates(resultPage, finalData)).toEqual(['CONFIRMADO'])
      const movements = await resultPage.request.get(`${api}/api/inventory/planchas/${finalData.sheets[0]}/movimientos`, {
        headers: finalData.headers,
      })
      expect(movements.status()).toBe(200)
      expect((await movements.json()).filter(move => move.id_optimizacion === id)).toHaveLength(1)
      await confirmationPage.setOffline(true)
      const disconnected = resultPage.waitForEvent('requestfailed', request => request.url().includes(route))
      await resultPage.getByRole('button', { name: 'Actualizar resultado' }).click()
      await disconnected
      await expect(resultPage.getByText('Corte confirmado', { exact: true })).toBeVisible()
      await confirmationPage.setOffline(false)
      await resultPage.reload()
      await open(resultPage)
      await expect(resultPage.getByText('Corte confirmado', { exact: true })).toBeVisible()
    } finally {
      await confirmationPage.close()
    }
  } finally {
    await admin.close()
  }
})
