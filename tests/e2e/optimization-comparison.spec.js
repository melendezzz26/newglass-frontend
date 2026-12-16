// Autor: Fabricio Melendez Quezada. Revisor asignado: Andro Quispe.
import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { api, setup, login, loginApi, open, run, stock, capture, save } from './optimizationRealSupport.js';
import { parseComparisonV2, parseExecutionV2, parseComparisonEventV2 } from '../../src/features/optimization/comparisonV2Contract.js';

// Con el canal en vivo (SSE) la vista sigue la comparación sola y no muestra el botón
// «Actualizar resultado»; sin canal, el botón sigue siendo la forma de recargar.
async function refreshResult(page) {
  const button = page.getByRole('button', { name: 'Actualizar resultado', exact: true });
  if (await button.isVisible()) await button.click();
  else await expect(page.getByRole('status').filter({ hasText: 'Actualización en tiempo real' }).first()).toBeVisible();
}

test('HU-MAT-001: dos fuentes reales y sobrantes confirmados conservan su origen', async ({ page }, info) => {
  test.setTimeout(120_000);
  const data = await setup(page, 'remnant', { createOrders: false });
  const order = await page.request.post(`${api}/api/orders`, { headers: data.headers, data: {
    id_cliente: 41, piezas: [{ ...data.materials[0], tipo_forma: 'RECTANGULO', cantidad: 2, width_mm: 60, height_mm: 50 }],
  } });
  expect(order.status()).toBe(201);
  const orderId = (await order.json()).id_pedido;
  await login(page, data.actors.all, { comparative: true }); await open(page);
  await page.getByRole('checkbox', { name: new RegExp(`Pedido #${orderId}\\b`) }).check();
  await page.getByLabel('Métodos').selectOption('comparison-v2');
  const accepted = page.waitForResponse(r => new URL(r.url()).pathname === '/api/optimization/comparisons-v2' && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Comparar con los seis motores', exact: true }).click();
  const initial = parseComparisonV2(await (await accepted).json());
  const endpoint = `${api}/api/optimization/comparisons-v2/${initial.comparison_id}`;
  let current;
  await expect.poll(async () => {
    current = parseComparisonV2(await (await page.request.get(endpoint, { headers: data.headers })).json());
    return current.terminal;
  }, { timeout: 90_000 }).toBe(true);
  const execution = current.executions.find(e => e.method === 'FF');
  const payload = parseExecutionV2(await (await page.request.get(`${endpoint}/executions/${execution.execution_id}`, { headers: data.headers })).json(), current, execution);
  const sources = payload.result.materials_used;
  expect(sources).toHaveLength(2);
  const sheet = sources.find(s => s.material_source === 'PLANCHA');
  const remnant = sources.find(s => s.material_source === 'RETAZO');
  expect(sheet.material_id).toBe(data.sheets[0]);
  expect(remnant.material_id).toBe(data.remnants[0]); expect(remnant.codigo).toBeTruthy();
  expect(payload.result.residual_regions.length).toBeGreaterThan(0);
  await refreshResult(page);
  await page.getByRole('tab', { name: /^FF(?:\s|$)/ }).click();
  let panel = page.getByRole('tabpanel').filter({ visible: true });
  await expect(panel.getByText(/La simulación no descuenta existencias/)).toBeVisible();
  for (const source of sources) {
    const identity = source.material_source === 'PLANCHA' ? `Plancha #${source.material_id}` : `Retazo ${source.codigo}`;
    const summary = panel.getByRole('region', { name: 'Materiales propuestos' }).getByText(identity, { exact: false }).first(); await expect(summary).toBeVisible(); await summary.click();
    const expected = payload.result.placements.filter(p => p.material_source === source.material_source && p.material_id === source.material_id && p.stock_unit_index === source.stock_unit_index);
    expect(expected).toHaveLength(1);
    await expect(panel.getByLabel(`Piezas en ${identity}, unidad ${source.stock_unit_index}`)).toContainText(`unidad ${expected[0].unit_index}`);
    await panel.getByLabel('Plancha o retazo').selectOption(`${source.material_source}:${source.material_id}:${source.stock_unit_index}`);
    await expect(panel.getByLabel('Plancha o retazo')).toHaveValue(`${source.material_source}:${source.material_id}:${source.stock_unit_index}`);
  }
  await expect(page.getByRole('region', { name: 'Inventario registrado' })).toHaveCount(0);
  await capture(page, info, 'fuentes-multiples');
  await page.screenshot({ path: info.outputPath('fuentes-multiples-completo.png'), fullPage: true, animations: 'disabled' });
  await page.getByRole('tab', { name: 'Comparación', exact: true }).click();
  await page.getByRole('radio', { name: 'Elegir First Fit', exact: true }).check();
  await page.getByRole('button', { name: 'Confirmar distribución elegida', exact: true }).click();
  const confirmation = page.waitForResponse(r => r.url() === `${endpoint}/confirm` && r.request().method() === 'POST');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Confirmar corte', exact: true }).click();
  const confirmed = await confirmation; expect(confirmed.status()).toBe(200);
  const receipt = (await confirmed.json()).receipt;
  expect(receipt.remnants_created.length).toBeGreaterThan(0);
  const inventory = await (await page.request.get(`${api}/api/inventory/retazos`, { headers: data.headers })).json();
  for (const created of receipt.remnants_created) {
    expect(created.codigo).toBeTruthy();
    expect(inventory.find(r => r.id_retazo === created.id_retazo)?.codigo).toBe(created.codigo);
    await expect(page.getByRole('region', { name: 'Inventario registrado' })).toContainText(created.codigo);
  }
  await page.getByRole('button', { name: 'Ver comparaciones anteriores', exact: true }).click();
  await page.getByRole('button', { name: `Ver comparación #${initial.comparison_id}`, exact: true }).click();
  await page.getByRole('tab', { name: /^FF(?:\s|$)/ }).click();
  panel = page.getByRole('tabpanel').filter({ visible: true });
  await expect(panel.getByText(/El corte fue confirmado/)).toBeVisible();
  for (const source of sources) {
    const identity = source.material_source === 'PLANCHA' ? `Plancha #${source.material_id}` : `Retazo ${source.codigo}`;
    await panel.getByRole('region', { name: 'Materiales propuestos' }).getByText(identity, { exact: false }).first().click();
  }
  await capture(page, info, 'sobrante-confirmado');
  await page.screenshot({ path: info.outputPath('sobrante-confirmado-completo.png'), fullPage: true, animations: 'disabled' });
});

for (const scenario of ['single', 'remnant']) {
  test(`HU-MAT-001: trazabilidad real para ${scenario} en seis motores`, async ({ page }, info) => {
    test.setTimeout(120_000);
    const data = await setup(page, scenario);
    await login(page, data.actors.all, { comparative: true }); await open(page);
    await page.getByRole('checkbox', { name: new RegExp(`Pedido #${data.orders[0]}\\b`) }).check();
    await page.getByLabel('Métodos').selectOption('comparison-v2');
    const accepted = page.waitForResponse(r => new URL(r.url()).pathname === '/api/optimization/comparisons-v2' && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Comparar con los seis motores', exact: true }).click();
    const initial = parseComparisonV2(await (await accepted).json());
    const endpoint = `${api}/api/optimization/comparisons-v2/${initial.comparison_id}`;
    let current;
    await expect.poll(async () => {
      current = parseComparisonV2(await (await page.request.get(endpoint, { headers: data.headers })).json());
      return current.terminal;
    }, { timeout: 90_000 }).toBe(true);
    const labels = ['FF', 'BF', 'WF', 'HF', 'BRF', 'BS-2'];
    await refreshResult(page);
    for (const [index, execution] of current.executions.entries()) {
      const response = await page.request.get(`${endpoint}/executions/${execution.execution_id}`, { headers: data.headers });
      const { result } = parseExecutionV2(await response.json(), current, execution);
      const source = result.materials_used.find(s => s.material_source === (scenario === 'single' ? 'PLANCHA' : 'RETAZO'));
      expect(source).toBeTruthy();
      if (scenario === 'remnant') expect(source.codigo).toBeTruthy();
      const identity = scenario === 'single' ? `Plancha #${source.material_id}` : `Retazo ${source.codigo}`;
      await page.getByRole('tab', { name: new RegExp(`^${labels[index]}(?:\\s|$)`) }).click();
      const panel = page.getByRole('tabpanel').filter({ visible: true });
      await expect(panel.getByRole('region', { name: 'Materiales propuestos' }).getByText(identity, { exact: false }).first()).toBeVisible();
      if (index === 0) {
        await panel.getByRole('region', { name: 'Materiales propuestos' }).getByText(identity, { exact: false }).first().click();
        await expect(panel.getByLabel(new RegExp(`Piezas en ${identity}`))).toBeVisible();
        await capture(page, info, `hu-mat-${scenario}`);
      }
    }
  });
}

test('S2: ocho fuentes se revisan en el dialogo sin desbordamiento ni consumo duplicado', async ({ page }, info) => {
  test.setTimeout(90_000);
  const data = await setup(page, 'many-sources');
  const before = await stock(page, data);
  await login(page, data.actors.all, { comparative: true }); await open(page);
  await page.getByRole('checkbox', { name: new RegExp(`Pedido #${data.orders[0]}\\b`) }).check();
  await page.getByLabel('Métodos').selectOption('comparison-v2');
  const accepted = page.waitForResponse(r => new URL(r.url()).pathname === '/api/optimization/comparisons-v2' && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Comparar con los seis motores', exact: true }).click();
  const initial = parseComparisonV2(await (await accepted).json());
  const endpoint = `${api}/api/optimization/comparisons-v2/${initial.comparison_id}`;
  let current;
  await expect.poll(async () => {
    const response = await page.request.get(endpoint, { headers: data.headers });
    expect(response.status()).toBe(200); current = parseComparisonV2(await response.json()); return current.terminal;
  }, { timeout: 60_000 }).toBe(true);
  const execution = current.executions.find(e => e.method === 'WF');
  const response = await page.request.get(`${endpoint}/executions/${execution.execution_id}`, { headers: data.headers });
  const saved = parseExecutionV2(await response.json(), current, execution);
  expect(saved.result.materials_used).toHaveLength(8);
  expect(saved.result.materials_used.every(s => s.material_id === data.sheets[0])).toBe(true);
  expect(new Set(saved.result.materials_used.map(s => s.stock_unit_index)).size).toBe(8);
  await refreshResult(page);
  // EN-UX-002: fuente física distinta debe limpiar selección en un trabajo real de 8 planchas, sin afectar inventario.
  const wfTab = page.getByRole('tab', { name: /^WF/ });
  await wfTab.click();
  const wfPanel = page.locator(`[id="${await wfTab.getAttribute('aria-controls')}"]`);
  await wfPanel.getByRole('button', { name: /Resultado/ }).click();
  const wfCanvas = wfPanel.getByRole('region', { name: 'Distribución de piezas', exact: true });
  const wfSources = wfCanvas.getByLabel('Plancha o retazo');
  await expect(wfSources.locator('option')).toHaveCount(8);
  await wfCanvas.locator('[data-placement]').first().click();
  await expect(wfCanvas.getByRole('complementary', { name: 'Inspector de pieza' })).toContainText('Pieza #');
  await wfSources.selectOption({ index: 1 });
  await expect(wfCanvas.getByRole('complementary', { name: 'Inspector de pieza' })).toContainText('Selecciona una pieza del patrón');
  await expect(wfCanvas.locator('[data-placement][data-selected="true"]')).toHaveCount(0);
  await page.getByRole('tab', { name: 'Comparación', exact: true }).click();
  await page.getByRole('radio', { name: 'Elegir Worst Fit', exact: true }).check();
  await page.getByRole('button', { name: 'Confirmar distribución elegida', exact: true }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('8 planchas comerciales');
  const box = await dialog.boundingBox();
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize().height);
  await expect(dialog.getByRole('button', { name: 'Confirmar corte', exact: true })).toBeInViewport();
  const review = dialog.getByRole('region', { name: 'Revisar materiales de la distribución' });
  await review.focus();
  await page.keyboard.press('End');
  if (info.project.name.includes('mobile')) await expect.poll(() => review.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Cancelar', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Confirmar corte', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(review).toBeFocused();
  await capture(page, info, 'ocho-fuentes-confirmacion');
  await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click();
  expect(await stock(page, data)).toEqual(before);
  await page.getByRole('button', { name: 'Confirmar distribución elegida', exact: true }).click();
  await dialog.getByRole('button', { name: 'Confirmar corte', exact: true }).click();
  await expect(page.getByText('Corte confirmado', { exact: true })).toBeVisible();
  const after = await stock(page, data);
  expect(after.sheets.find(s => s.id_plancha === data.sheets[0]).cantidad).toBe(0);
  const movements = await page.request.get(`${api}/api/inventory/planchas/${data.sheets[0]}/movimientos`, { headers: data.headers });
  const recorded = (await movements.json()).filter(m => m.id_optimizacion === current.comparison_id);
  expect(recorded).toHaveLength(1);
  expect(recorded[0].cantidad_afectada).toBe(8);
});

test('TA-043 B08 smoke: seleccion manual y confirmacion v2 atomica real', async ({ page }, info) => {
  test.setTimeout(90_000);
  const data = await setup(page, 'single');
  const stockBefore = await stock(page, data), requests = [];
  page.on('request', request => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/optimization/comparisons-v2') requests.push(request.url());
  });
  await login(page, data.actors.all, { comparative: true }); await open(page);
  await page.getByRole('checkbox', { name: new RegExp(`Pedido #${data.orders[0]}\\b`) }).check();
  await page.getByLabel('Métodos').selectOption('comparison-v2');
  const acceptedResponse = page.waitForResponse(r => new URL(r.url()).pathname === '/api/optimization/comparisons-v2' && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Comparar con los seis motores', exact: true }).click();
  const acceptedHttp = await acceptedResponse; expect(acceptedHttp.status()).toBe(201);
  const accepted = parseComparisonV2(await acceptedHttp.json());
  const endpoint = `${api}/api/optimization/comparisons-v2/${accepted.comparison_id}`;
  const read = async () => {
    const response = await page.request.get(endpoint, { headers: data.headers });
    expect(response.status()).toBe(200); return parseComparisonV2(await response.json());
  };
  let current;
  await expect.poll(async () => { current = await read(); return current.terminal; }, { timeout: 60_000 }).toBe(true);
  expect(current.executions.every(e => e.complete && e.result_available)).toBe(true);
  expect(Number(current.configuration.paso_angular_grados)).toBe(5);
  await expect(page.getByText('Comparación finalizada', { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Comparación', exact: true }).click();
  const db = () => JSON.parse(execFileSync('python', ['-m', 'tests.optimization_b08_snapshot', String(current.comparison_id)],
    { cwd: fileURLToPath(new URL('../../../backend/', import.meta.url)), encoding: 'utf8' }));
  const before = db();
  expect(await stock(page, data)).toEqual(stockBefore);
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
  // Keep the real selection response pending until the native control has been
  // checked. This exposes React restoring an old checked prop after onChange.
  let releaseSelection;
  const selectionResponse = new Promise(resolve => { releaseSelection = resolve; });
  await page.route(`${endpoint}/selection`, async route => {
    const response = await route.fetch();
    await selectionResponse;
    await route.fulfill({ response });
  }, { times: 1 });
  const m5 = page.getByRole('radio', { name: 'Elegir Best Residual Fit', exact: true });
  const originalRadio = await m5.elementHandle();
  try {
    await m5.check();
    await expect(m5).toBeChecked();
    await expect(m5).toBeFocused();
    expect(await originalRadio.evaluate(element => element.isConnected)).toBe(true);
    await expect(page.getByRole('button', { name: 'Procesando…', exact: true })).toBeDisabled();
  } finally {
    save(info, 'b08-pending-selection.json', await originalRadio.evaluate(element => ({
      connected: element.isConnected, checked: element.checked,
      focused: document.activeElement === element, disabled: element.disabled,
    })));
    releaseSelection();
  }
  await expect(page.getByRole('button', { name: 'Confirmar distribución elegida' })).toBeEnabled();
  await expect(m5).toBeChecked();
  // Traverse the native group with the keyboard, including wraparound. Every
  // eligible engine must keep focus and its saved selection before continuing.
  let focused = m5;
  for (const name of ['Beam Search acotada', 'First Fit', 'Best Fit', 'Worst Fit', 'Hole Filling', 'Best Residual Fit']) {
    await focused.press('ArrowDown');
    focused = page.getByRole('radio', { name: `Elegir ${name}`, exact: true });
    await expect(focused).toBeChecked();
    await expect(page.getByRole('button', { name: 'Confirmar distribución elegida' })).toBeEnabled();
    await expect(focused).toBeFocused();
    await expect(focused).toBeChecked();
  }
  current = await read();
  const chosen = current.executions.find(e => e.method === 'M5');
  expect(current.selected_execution_id).toBe(chosen.execution_id);
  const afterSelection = db();
  for (const field of ['sheets', 'remnants', 'movements', 'orders']) expect(afterSelection[field]).toEqual(before[field]);
  const results = {};
  for (const execution of current.executions) {
    const response = await page.request.get(`${endpoint}/executions/${execution.execution_id}`, { headers: data.headers });
    expect(response.status()).toBe(200); results[execution.execution_id] = await response.json();
  }
  await capture(page, info, 'b08-manual-choice');
  await page.getByRole('button', { name: 'Confirmar distribución elegida' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Best Residual Fit');
  await expect(page.getByRole('alertdialog').getByRole('region', { name: 'Materiales propuestos' })).toContainText(`Plancha #${data.sheets[0]}`);
  await capture(page, info, 'b08-confirmation-dialog');
  const confirmationResponse = page.waitForResponse(r => r.url() === `${endpoint}/confirm` && r.request().method() === 'POST');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Confirmar corte', exact: true }).click();
  const confirmedHttp = await confirmationResponse; expect(confirmedHttp.status()).toBe(200);
  const receipt = await confirmedHttp.json();
  await expect(page.getByText(new RegExp(`Trabajo #${current.comparison_id} confirmado`))).toBeVisible();
  const after = db();
  const consumed = receipt.receipt.materials_consumed;
  expect(consumed).toHaveLength(1);
  expect(consumed[0].material_id).toBe(data.sheets[0]);
  await expect(page.getByRole('region', { name: 'Inventario registrado' })).toContainText(`Plancha #${data.sheets[0]}`);
  await page.getByRole('button', { name: 'Ver comparaciones anteriores' }).click();
  await page.getByRole('button', { name: `Ver comparación #${current.comparison_id}`, exact: true }).click();
  await expect(page.getByText('Corte confirmado', { exact: true })).toBeVisible();
  expect(requests).toHaveLength(1);
  for (const sheet of before.sheets) {
    const expected = consumed.filter(s => s.material_source === 'PLANCHA' && s.material_id === sheet.id_plancha).length;
    expect(after.sheets.find(s => s.id_plancha === sheet.id_plancha).cantidad).toBe(sheet.cantidad - expected);
  }
  const movements = after.movements.filter(m => !before.movements.some(old => old.id_movimiento === m.id_movimiento));
  expect(movements).toHaveLength(1);
  expect(movements[0]).toMatchObject({ id_optimizacion: current.comparison_id, id_plancha: data.sheets[0], cantidad_afectada: 1 });
  expect(after.orders.every(o => o.estado === 'CONFIRMADO')).toBe(true);
  for (const remnant of after.remnants.filter(r => !before.remnants.some(old => old.id_retazo === r.id_retazo)))
    expect(remnant.id_ejecucion_origen).toBe(chosen.execution_id);
  const retry = await page.request.post(`${endpoint}/confirm`, { headers: { ...data.headers,
    'Idempotency-Key': confirmedHttp.request().headers()['idempotency-key'] }, data: confirmedHttp.request().postDataJSON() });
  expect(retry.status()).toBe(200); expect(await retry.json()).toEqual(receipt); expect(db()).toEqual(after);
  await page.reload(); await open(page);
  await expect(page.getByText('Corte confirmado', { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Comparación', exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Elegir Best Residual Fit', exact: true })).toBeChecked();
  for (const radio of await page.getByRole('radio').all()) await expect(radio).toBeDisabled();
  expect(requests).toHaveLength(1);
  for (const execution of current.executions) {
    const response = await page.request.get(`${endpoint}/executions/${execution.execution_id}`, { headers: data.headers });
    expect(response.status()).toBe(200);
    expect((await response.json()).result.placements).toEqual(results[execution.execution_id].result.placements);
  }
  await capture(page, info, 'b08-confirmed-history');
  save(info, 'b08-confirmation.json', { current, receipt, before, afterSelection, after,
    originalResults: results, recovered: await read(), posts: requests.length, retry: 'SAME_RECEIPT_NO_DELTA' });
});

test('TA-043 B06 smoke: API publica seis motores, recuperacion y compatibilidad real', async ({ page }, info) => {
  test.setTimeout(90_000);
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  const data = await setup(page, 'single', { createOrders: false });
  const before = await stock(page, data);
  const allInventory = async () => {
    const read = async route => {
      const response = await page.request.get(`${api}/api/inventory/${route}`, { headers: data.headers });
      expect(response.status()).toBe(200); return response.json();
    };
    const sheets = await read('planchas'); const remnants = await read('retazos');
    const routes = [...sheets.map(s => `planchas/${s.id_plancha}/movimientos`),
      ...remnants.map(r => `retazos/${r.id_retazo}/movimientos`)];
    const movements = [];
    // La suite acumula inventario: leer todos los historiales en orden evita
    // una ráfaga de conexiones proporcional a los datos de escenarios previos.
    for (const route of routes) movements.push(await read(route));
    return { sheets, remnants, movements };
  };
  const allBefore = await allInventory();
  const created = await page.request.post(`${api}/api/orders`, { headers: data.headers, data: { id_cliente: 41, piezas: [
    { ...data.materials[0], tipo_forma: 'RECTANGULO', cantidad: 1, width_mm: 10, height_mm: 10 },
    { ...data.materials[0], tipo_forma: 'CIRCUNFERENCIA', cantidad: 1, radius_mm: 5 },
    { ...data.materials[0], tipo_forma: 'POLIGONO_CONVEXO', cantidad: 1, vertices_mm: [[0, 0], [12, 0], [0, 10]] },
  ] } });
  expect(created.status()).toBe(201); data.orders = [(await created.json()).id_pedido];
  await login(page, data.actors.all, { comparative: true }); await open(page);
  const http = async (path, { method = 'GET', body, key } = {}) => page.evaluate(async args => {
    const response = await fetch(args.url, { method: args.method, headers: args.headers,
      ...(args.body ? { body: JSON.stringify(args.body) } : {}) });
    const text = await response.text();
    return { status: response.status, location: response.headers.get('Location'),
      body: response.headers.get('content-type')?.includes('application/json') ? JSON.parse(text) : text };
  }, { url: `${api}${path}`, method, body,
    headers: { ...data.headers, 'Content-Type': 'application/json', ...(key ? { 'Idempotency-Key': key } : {}) } });
  expect((await http('/health/ready')).status).toBe(200);
  const key = `b06-browser-${info.project.name}`;
  const post = await http('/api/optimization/comparisons-v2', { method: 'POST', body: { order_ids: data.orders }, key });
  expect(post.status).toBe(201);
  const accepted = parseComparisonV2(post.body);
  let current;
  await expect.poll(async () => {
    const response = await http(post.location); expect(response.status).toBe(200);
    current = parseComparisonV2(response.body); return current.terminal;
  }, { timeout: 30_000 }).toBe(true);
  expect(current.methods).toEqual(['FF', 'BF', 'WF', 'HF', 'M5', 'M6-BS']);
  expect(Number(current.configuration.paso_angular_grados)).toBe(5);
  expect(current.executions.every(e => e.complete && e.result_available && e.diagnostic.termination_reason === 'COMPLETED')).toBe(true);
  const results = [];
  for (const execution of current.executions) {
    const result = await http(`${post.location}/executions/${execution.execution_id}`);
    expect(result.status).toBe(200); results.push(parseExecutionV2(result.body, current, execution));
    expect(result.body.result.placed_units).toBe(3); expect(result.body.result.metrics).not.toBeNull();
  }
  const stream = await http(`${post.location}/events`); expect(stream.status).toBe(200);
  const events = stream.body.trim().split('\n').map(line => parseComparisonEventV2(JSON.parse(line), current));
  expect(events.filter(e => e.event === 'result_persisted')).toHaveLength(6);
  expect(events.at(-1).event).toBe('comparison_finished');
  expect((await http('/api/optimization/comparisons-v2/requests/' + key)).body).toEqual(current);
  const replay = await http('/api/optimization/comparisons-v2', { method: 'POST', body: { order_ids: data.orders }, key });
  expect(replay.status).toBe(201); expect(replay.body.comparison_id).toBe(accepted.comparison_id);
  expect((await http(`/api/optimization/comparisons/${current.comparison_id}`)).status).toBe(409);
  await page.reload(); await open(page);
  expect((await http(post.location)).body).toEqual(current);
  expect(await stock(page, data)).toEqual(before);
  expect(await allInventory()).toEqual(allBefore);
  save(info, 'b06-six-results.json', { accepted, current, results, events, runtime: data.runtime,
    inventoryBefore: before, inventoryAfter: await stock(page, data),
    allInventoryBefore: allBefore, allInventoryAfter: await allInventory(),
    visualIntegration: 'PENDING_B07', smokeIntegral: 'PENDING_B09_B11' });
  await capture(page, info, 'b06-current-application');
  const released = await http(`${post.location}/release`, { method: 'POST', body: { expected_version: current.version } });
  expect(released.status).toBe(200); expect(released.body.released).toBe(true);
  // Real existing UI remains FF/BF/WF; no v2 tabs are created by this test.
  await page.reload(); await open(page);
  await page.getByRole('checkbox', { name: new RegExp(`Pedido #${data.orders[0]}\\b`) }).check();
  const v1post = page.waitForResponse(r => new URL(r.url()).pathname === '/api/optimization/comparisons' && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Comparar con los tres motores', exact: true }).click();
  const v1response = await v1post; expect(v1response.status()).toBe(201);
  const v1id = (await v1response.json()).comparison_id;
  await expect(page.getByText('Comparación finalizada', { exact: true })).toBeVisible();
  await expect(page.getByRole('tab')).toHaveCount(4);
  const v1 = await http(`/api/optimization/comparisons/${v1id}`);
  expect(v1.body.executions.map(e => e.method)).toEqual(['FF', 'BF', 'WF']);
  const mismatch = await http(`/api/optimization/comparisons-v2/${v1id}`);
  expect(mismatch.status).toBe(409); expect(mismatch.body.detail.code).toBe('COMPARISON_PROFILE_MISMATCH');
  expect((await http('/api/optimization/comparisons-v2', { method: 'POST', body: { order_ids: data.orders }, key: 'browser-conflict-0001' })).status).toBe(409);
  expect((await http('/api/optimization/comparisons-v2/0')).status).toBe(422);
  await page.reload(); await open(page);
  await expect(page.getByText('Comparación finalizada', { exact: true })).toBeVisible();
  expect((await http(`/api/optimization/comparisons/${v1id}`)).body).toEqual(v1.body);
  await page.getByRole('button', { name: 'Liberar pedidos sin confirmar', exact: true }).click();
  await expect(page.getByText(new RegExp(`Trabajo #${v1id} liberado sin confirmar`))).toBeVisible();
  const legacy = await http('/api/optimization/runs', { method: 'POST', body: { order_ids: data.orders } });
  expect(legacy.status).toBe(201);
  const lines = legacy.body.trim().split('\n').map(JSON.parse);
  expect(lines.at(-1).event).toBe('optimization_completed');
  const ff = await http(`/api/optimization/runs/${lines[0].id_optimizacion}`);
  expect(ff.status).toBe(200); expect(ff.body.metodo).toBe('FF'); expect(ff.body.completo).toBe(true);
  expect(await stock(page, data)).toEqual(before); expect(errors).toEqual([]);
  expect(await allInventory()).toEqual(allBefore);
  save(info, 'b06-history-legacy.json', { v1: v1.body, legacy: ff.body, mismatch, cleanup: 'HARNESS_OWNED_SERVICES' });
});

test('TA-043 B07 smoke: interfaz v2, seis distribuciones y recuperacion visual real', async ({ page }, info) => {
  test.setTimeout(180_000);
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  const v2Posts = [], v1Posts = [];
  page.on('request', request => {
    if (request.method() !== 'POST') return;
    const pathname = new URL(request.url()).pathname;
    if (pathname === '/api/optimization/comparisons-v2') v2Posts.push(request);
    if (pathname === '/api/optimization/comparisons') v1Posts.push(request);
  });
  const data = await setup(page, 'single', { createOrders: false });
  const allInventory = async () => {
    const read = async route => {
      const response = await page.request.get(`${api}/api/inventory/${route}`, { headers: data.headers });
      expect(response.status()).toBe(200); return response.json();
    };
    const sheets = await read('planchas'), remnants = await read('retazos');
    const routes = [...sheets.map(sheet => `planchas/${sheet.id_plancha}/movimientos`),
      ...remnants.map(remnant => `retazos/${remnant.id_retazo}/movimientos`)];
    const movements = [];
    for (const route of routes) movements.push(await read(route));
    return { sheets, remnants, movements };
  };
  const inventoryBefore = await allInventory(), stockBefore = await stock(page, data);
  const created = await page.request.post(`${api}/api/orders`, { headers: data.headers, data: { id_cliente: 41, piezas: [
    { ...data.materials[0], tipo_forma: 'RECTANGULO', cantidad: 1, width_mm: 10, height_mm: 10 },
    { ...data.materials[0], tipo_forma: 'CIRCUNFERENCIA', cantidad: 1, radius_mm: 5 },
    { ...data.materials[0], tipo_forma: 'POLIGONO_CONVEXO', cantidad: 1, vertices_mm: [[0, 0], [12, 0], [0, 10]] },
  ] } });
  expect(created.status()).toBe(201); data.orders = [(await created.json()).id_pedido];

  await login(page, data.actors.all, { comparative: true }); await open(page);
  await page.getByRole('checkbox', { name: new RegExp(`Pedido #${data.orders[0]}\\b`) }).check();
  await page.getByLabel('Métodos').selectOption('comparison-v2');
  const acceptedResponse = page.waitForResponse(response => new URL(response.url()).pathname === '/api/optimization/comparisons-v2'
    && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Comparar con los seis motores', exact: true }).click();
  const acceptedHttp = await acceptedResponse;
  expect(acceptedHttp.status()).toBe(201);
  const accepted = parseComparisonV2(await acceptedHttp.json());
  const idempotencyKey = acceptedHttp.request().headers()['idempotency-key'];
  expect(idempotencyKey).toMatch(/^[A-Za-z0-9_-]{8,64}$/);

  let current;
  await expect.poll(async () => {
    const response = await page.request.get(`${api}/api/optimization/comparisons-v2/${accepted.comparison_id}`, { headers: data.headers });
    expect(response.status()).toBe(200); current = parseComparisonV2(await response.json()); return current.terminal;
  }, { timeout: 60_000, intervals: [100, 250, 500] }).toBe(true);
  expect(current.methods).toEqual(['FF', 'BF', 'WF', 'HF', 'M5', 'M6-BS']);
  expect(Number(current.configuration.paso_angular_grados)).toBe(5);
  expect(current.executions.every(execution => execution.complete && execution.result_available
    && execution.diagnostic.termination_reason === 'COMPLETED')).toBe(true);
  await expect(page.getByText(/Comparación finalizada/)).toBeVisible();
  await expect(page.getByRole('tab')).toHaveCount(7);
  await page.getByText('Consulta avanzada', { exact: true }).click();
  await page.getByLabel('Recuperar por clave idempotente').fill(idempotencyKey);
  await page.getByRole('button', { name: 'Recuperar', exact: true }).click();
  await expect(page.getByRole('tab')).toHaveCount(7);
  expect(v2Posts).toHaveLength(1);
  await page.getByRole('tab', { name: 'Comparación', exact: true }).click();
  await expect(page.getByRole('radio')).toHaveCount(6);
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Confirmar distribución elegida' })).toBeDisabled();

  const results = {}, manifests = {}, masks = {};
  for (const execution of current.executions) {
    const prefix = `/api/optimization/comparisons-v2/${current.comparison_id}/executions/${execution.execution_id}`;
    const response = await page.request.get(`${api}${prefix}`, { headers: data.headers });
    expect(response.status()).toBe(200);
    const value = parseExecutionV2(await response.json(), current, execution);
    expect(value.result).not.toBeNull(); expect(value.result.placed_units).toBe(3);
    expect(value.result.metrics).not.toBeNull();
    const geometryTypes = new Set(value.result.placements.map(placement => placement.geometria.type));
    expect([...geometryTypes].sort()).toEqual(['CIRCUNFERENCIA', 'POLIGONO_CONVEXO', 'RECTANGULO']);
    expect(value.result.placements.every(placement => Number(placement.rotation_deg) % 5 === 0)).toBe(true);
    results[execution.method] = value;

    const manifestResponse = await page.request.get(`${api}${prefix}/visual`, { headers: data.headers });
    expect(manifestResponse.status()).toBe(200);
    const manifest = await manifestResponse.json();
    expect(manifest).toMatchObject({ profile: 'comparison-v2', schema_version: 2,
      comparison_id: current.comparison_id, execution_id: execution.execution_id, method: execution.method });
    manifests[execution.method] = manifest;
    for (const descriptor of manifest.items) {
      expect(descriptor).toMatchObject({ profile: 'comparison-v2', schema_version: 2,
        comparison_id: current.comparison_id, execution_id: execution.execution_id, method: execution.method });
    }
    if (manifest.items.length) {
      const descriptor = manifest.items[0];
      const maskResponse = await page.request.get(`${api}${prefix}/visual/masks/${descriptor.mask_ref}`, { headers: data.headers });
      expect(maskResponse.status()).toBe(200);
      const mask = await maskResponse.json();
      expect(mask).toMatchObject({ profile: 'comparison-v2', comparison_id: current.comparison_id,
        execution_id: execution.execution_id, method: execution.method, mask_ref: descriptor.mask_ref });
      masks[execution.method] = mask;
    }
  }
  expect(Object.keys(masks).length).toBeGreaterThan(0);

  const tableTab = page.getByRole('tab', { name: /^Comparación/ });
  await tableTab.click();
  const table = page.getByRole('table', { name: 'Métricas de 6 motores', exact: true });
  await expect(table).toContainText('Métricas de 6 motores');
  await expect(page.getByText(/no se ordenan ni recomiendan un motor/)).toBeVisible();
  const headings = await table.locator('thead th').allTextContents();
  expect(headings).toEqual(['Motor', 'Estado / Cobertura', 'Planchas / Retazos reutilizados',
    'Aprovechamiento', 'Merma / recuperable', 'Elegibilidad y acciones']);
  await expect(table.locator('tbody tr')).toHaveCount(6);
  const formatArea = value => `${new Intl.NumberFormat('es-PE', { maximumFractionDigits: 3 }).format(Number(value) / 1_000_000)} m²`;
  for (const execution of current.executions) {
    const name = ({ FF: 'First Fit', BF: 'Best Fit', WF: 'Worst Fit', HF: 'Hole Filling',
      M5: 'Best Residual Fit', 'M6-BS': 'Beam Search acotada' })[execution.method];
    const row = table.locator('tbody tr').filter({ hasText: name });
    await expect(row).toHaveCount(1);
    await expect(row.locator('td').nth(0)).toContainText('Completo');
    await expect(row.locator('td').nth(0)).toContainText(`${execution.placed_units} / ${execution.total_units}`);
    const metrics = results[execution.method].execution.metrics;
    const remnants = results[execution.method].result.materials_used
      .filter(source => source.material_source === 'RETAZO').length;
    await expect(row.locator('td').nth(1)).toContainText(`${metrics.planchas_nuevas_usadas} / ${remnants}`);
    await expect(row.locator('td').nth(2)).toContainText('%');
    await expect(row.locator('td').nth(3)).toContainText(formatArea(metrics.merma_mm2));
    await expect(row.locator('td').nth(3)).toContainText(formatArea(metrics.retazo_recuperable_mm2));
    await expect(row.locator('td').nth(4)).toContainText('Elegir');
  }
  await page.getByText('Datos técnicos exactos de los seis motores').click();
  const technical = page.getByRole('table', { name: 'Áreas en mm² y tiempos en ms, sin redondeo' });
  await expect(technical.locator('tbody tr')).toHaveCount(6);
  for (const execution of current.executions) {
    const row = technical.locator('tbody tr').filter({ hasText: execution.method }).first();
    const metrics = results[execution.method].execution.metrics;
    await expect(row.locator('td').nth(0)).toContainText(String(metrics.tiempo_computacional_ms));
    await expect(row.locator('td').nth(1)).toContainText(String(metrics.merma_mm2));
    await expect(row.locator('td').nth(2)).toContainText(String(metrics.retazo_recuperable_mm2));
    await expect(row.locator('td').nth(3)).toContainText(String(metrics.aprovechamiento_pct));
  }
  await capture(page, info, 'comparison-v2-six-metrics');

  const tabLabels = { FF: 'FF', BF: 'BF', WF: 'WF', HF: 'HF', M5: 'BRF', 'M6-BS': 'BS-2' };
  const visualEvidence = {};
  for (const execution of current.executions) {
    const tab = page.getByRole('tab', { name: new RegExp(`^${tabLabels[execution.method]}`) });
    if (execution.method === 'M5' || execution.method === 'M6-BS') {
      await expect(tab).toContainText(execution.method); // Alias visible junto al código real del motor.
    }
    const panel = page.locator(`[id="${await tab.getAttribute('aria-controls')}"]`);
    await tab.click();
    await panel.getByRole('button', { name: /Resultado/ }).click();
    const canvas = panel.getByRole('region', { name: 'Distribución de piezas', exact: true });
    const expectedKeys = results[execution.method].result.placements.map(placement => `${placement.id_pedido}:${placement.id_pieza}:${placement.unit_index}`).sort();
    await expect(canvas.locator('[data-placement]')).toHaveCount(expectedKeys.length);
    const actualKeys = await canvas.locator('[data-placement]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-placement')).sort());
    expect(actualKeys).toEqual(expectedKeys);
    // EN-UX-002: a real persisted placement can be inspected without recomputing the heuristic.
    if (execution.method === 'FF') {
      const first = results[execution.method].result.placements[0];
      const key = `${first.id_pedido}:${first.id_pieza}:${first.unit_index}`;
      await canvas.locator(`[data-placement="${key}"]`).click();
      const inspector = canvas.getByRole('complementary', { name: 'Inspector de pieza' });
      await expect(inspector).toContainText(`Pieza #${first.id_pieza}`);
      await expect(inspector).toContainText(`unidad ${first.unit_index}`);
      await expect(inspector).toContainText(`#${first.id_pedido}`);
      await expect(canvas.locator('[data-placement][data-selected="true"]')).toHaveCount(1);
      await canvas.getByRole('button', { name: 'Acercar 2D' }).click();
      await expect(canvas.getByLabel('Ampliación 2D')).toContainText('150 %');
      const second = results[execution.method].result.placements[1];
      const list = canvas.getByRole('list', { name: 'Colocaciones consultables' });
      const listButton = list.getByRole('button', {
        name: `Seleccionar pieza #${second.id_pieza}, unidad ${second.unit_index}, pedido #${second.id_pedido}`,
      });
      await listButton.focus(); await listButton.press('Enter');
      await expect(listButton).toBeFocused();
      await expect(listButton).toHaveAttribute('aria-pressed', 'true');
      await expect(inspector).toContainText(`Pieza #${second.id_pieza}`);
      await expect(canvas.locator('[data-placement][data-selected="true"]')).toHaveCount(1);
      // Viewports solicitados por la auditoría: verificar el inspector a la derecha y sin desbordar.
      const originalViewport = page.viewportSize();
      for (const viewport of [{ width: 1366, height: 768 }, { width: 1920, height: 1080 }]) {
        await page.setViewportSize(viewport);
        const geometry = await canvas.locator('.piece-inspection-layout').evaluate(node => {
          const main = node.querySelector('.piece-inspection-main').getBoundingClientRect();
          const inspector = node.querySelector('.piece-inspector').getBoundingClientRect();
          return { mainRight: main.right, inspectorLeft: inspector.left, inspectorRight: inspector.right,
            pageWidth: document.documentElement.scrollWidth, viewportWidth: window.innerWidth };
        });
        expect(geometry.inspectorLeft).toBeGreaterThanOrEqual(geometry.mainRight - 2);
        expect(geometry.inspectorRight).toBeLessThanOrEqual(viewport.width + 2);
        expect(geometry.pageWidth).toBeLessThanOrEqual(geometry.viewportWidth + 2);
        await capture(page, info, `en-ux-002-${viewport.width}x${viewport.height}`, canvas);
      }
      await page.setViewportSize(originalViewport);
      await capture(page, info, 'en-ux-002-2d-inspector', canvas);
    }
    await capture(page, info, `${execution.method}-2d`, canvas);
    await canvas.getByRole('button', { name: 'Ver en 3D', exact: true }).click();
    const scene = canvas.getByRole('region', { name: 'Vista 3D del resultado', exact: true });
    await expect(scene.locator('[data-piece-3d]')).toHaveCount(expectedKeys.length);
    expect((await scene.locator('[data-piece-3d]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-piece-3d')).sort())))
      .toEqual(expectedKeys);
    if (execution.method === 'FF') {
      await expect(scene.locator('[data-piece-3d][data-selected="true"]')).toHaveCount(1);
      const camera = scene.getByRole('slider', { name: 'Giro horizontal de la vista 3D' });
      const yaw = await camera.getAttribute('aria-valuenow');
      const third = results[execution.method].result.placements[2];
      const key = `${third.id_pedido}:${third.id_pieza}:${third.unit_index}`;
      await scene.locator(`[data-piece-3d="${key}"] .placement-3d-piece-surface`).click();
      await expect(camera).toHaveAttribute('aria-valuenow', yaw);
      await expect(scene.locator('[data-piece-3d][data-selected="true"]')).toHaveCount(1);
      await expect(canvas.getByRole('complementary', { name: 'Inspector de pieza' })).toContainText(`Pieza #${third.id_pieza}`);
      await capture(page, info, 'en-ux-002-3d-inspector', canvas);
    }
    await capture(page, info, `${execution.method}-3d`, scene);
    visualEvidence[execution.method] = { expectedKeys, displayedKeys: actualKeys, pieces3d: expectedKeys.length };
    if (manifests[execution.method].items.length) {
      await panel.getByRole('button', { name: /Máscaras/ }).click();
      await expect(panel.getByRole('heading', { name: 'Máscara real de la corrida' })).toBeVisible();
      await expect(panel.locator('[data-mask-ref]')).toBeVisible();
    }
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  const eventsResponse = await page.request.get(`${api}/api/optimization/comparisons-v2/${current.comparison_id}/events`, { headers: data.headers });
  expect(eventsResponse.status()).toBe(200);
  const events = (await eventsResponse.text()).trim().split('\n').map(JSON.parse);
  expect(events.filter(event => event.event === 'result_persisted')).toHaveLength(6);
  expect(events.filter(event => event.event === 'search_progress').every(event => event.method === 'M6-BS'
    && event.presentation === 'PROVISIONAL')).toBe(true);
  expect(events.some(event => event.method === 'M6-BS' && event.event === 'piece_placed')).toBe(false);

  const byKey = await page.request.get(`${api}/api/optimization/comparisons-v2/requests/${encodeURIComponent(idempotencyKey)}`, { headers: data.headers });
  expect(byKey.status()).toBe(200); expect(await byKey.json()).toEqual(current);
  await page.reload(); await open(page);
  await expect(page.getByRole('tab')).toHaveCount(7);
  expect(v2Posts).toHaveLength(1);
  const restored = await page.request.get(`${api}/api/optimization/comparisons-v2/${current.comparison_id}`, { headers: data.headers });
  expect(await restored.json()).toEqual(current);
  // Inspector historical works from placements and original units, even when transient masks expire.
  const historicalTab = page.getByRole('tab', { name: /^FF/ });
  await historicalTab.click();
  const historicalPanel = page.locator(`[id="${await historicalTab.getAttribute('aria-controls')}"]`);
  // La consulta histórica debe llegar al patrón persistido incluso si caducan
  // máscaras y eventos temporales, sin exigir navegar manualmente por fases vacías.
  await expect(historicalPanel.getByRole('heading', { name: 'Resultado de First Fit' })).toBeVisible();
  const historicalCanvas = historicalPanel.getByRole('region', { name: 'Distribución de piezas', exact: true });
  const historicalSelection = historicalCanvas.getByRole('list', { name: 'Colocaciones consultables' }).getByRole('button').first();
  await historicalSelection.click();
  await expect(historicalCanvas.getByRole('complementary', { name: 'Inspector de pieza' })).toContainText('Pedido de origen');
  await expect(historicalCanvas.locator('[data-placement][data-selected="true"]')).toHaveCount(1);
  expect(await stock(page, data)).toEqual(stockBefore); expect(await allInventory()).toEqual(inventoryBefore);
  await capture(page, info, 'comparison-v2-restored');
  save(info, 'b07-six-engine-ui.json', { accepted, current, results, manifests, masks, events,
    visualEvidence, postsAfterRestore: v2Posts.length, inventoryBefore, inventoryAfterV2: await allInventory(),
    profileV1VisualTabs: '4_EXPECTED', b08: 'NOT_EXERCISED_IN_ST_INC_07' });

  await page.getByRole('button', { name: 'Liberar pedidos sin confirmar', exact: true }).click();
  await expect(page.getByText(new RegExp(`Trabajo #${current.comparison_id} liberado sin confirmar`))).toBeVisible();
  await page.getByLabel('Métodos').selectOption('comparison-v1');
  await expect(page.getByRole('checkbox', { name: new RegExp(`Pedido #${data.orders[0]}\\b`) })).toBeEnabled();
  await page.getByRole('checkbox', { name: new RegExp(`Pedido #${data.orders[0]}\\b`) }).check();
  const v1Accepted = page.waitForResponse(response => new URL(response.url()).pathname === '/api/optimization/comparisons'
    && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Comparar con los tres motores', exact: true }).click();
  const v1Response = await v1Accepted; expect(v1Response.status()).toBe(201);
  let v1 = await v1Response.json();
  await expect(page.getByText(/Comparación finalizada/)).toBeVisible();
  v1 = await (await page.request.get(`${api}/api/optimization/comparisons/${v1.comparison_id}`, { headers: data.headers })).json();
  await expect(page.getByRole('tab')).toHaveCount(4);
  expect(v1.executions.map(execution => execution.method)).toEqual(['FF', 'BF', 'WF']);
  await page.reload(); await open(page);
  await expect(page.getByRole('tab')).toHaveCount(4);
  expect(v1Posts).toHaveLength(1);
  const historical = await page.request.get(`${api}/api/optimization/comparisons/${v1.comparison_id}`, { headers: data.headers });
  expect(historical.status()).toBe(200); expect(await historical.json()).toEqual(v1);
  await capture(page, info, 'comparison-v1-three-engines');
  await page.getByRole('button', { name: 'Liberar pedidos sin confirmar', exact: true }).click();
  await expect(page.getByText(new RegExp(`Trabajo #${v1.comparison_id} liberado sin confirmar`))).toBeVisible();

  await page.goto('/first-fit-compatibility.html'); await open(page);
  const legacy = await run(page, data, info);
  expect(legacy.result.metodo).toBe('FF');
  expect(await stock(page, data)).toEqual(stockBefore); expect(await allInventory()).toEqual(inventoryBefore);
  expect(errors).toEqual([]);
  save(info, 'b07-history-v1-legacy.json', { v1, legacy: legacy.result, inventoryBefore,
    inventoryAfterAllSimulation: await allInventory(), comparisonsPostedV2: v2Posts.length, comparisonsPostedV1: v1Posts.length });
});

test('TA-043 B02 smoke: historia v1 y FF intacta después del upgrade PostgreSQL', async ({ page }, info) => {
  test.setTimeout(120_000);
  const backend = fileURLToPath(new URL('../../../backend/', import.meta.url));
  const migrate = () => JSON.parse(execFileSync('python',
    ['-c', readFileSync(new URL('./b02_roundtrip.py', import.meta.url), 'utf8')],
    { cwd: backend, encoding: 'utf8' }));
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  const data = await setup(page, 'single');
  const inventory = await stock(page, data);
  await login(page, data.actors.all, { comparative: true }); await open(page);
  await page.getByRole('checkbox', { name: new RegExp(`Pedido #${data.orders[0]}\\b`) }).check();
  const accepted = page.waitForResponse(r => new URL(r.url()).pathname === '/api/optimization/comparisons'
    && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Comparar con los tres motores', exact: true }).click();
  const response = await accepted; expect(response.status()).toBe(201);
  const id = (await response.json()).comparison_id;
  await expect(page.getByText('Comparación finalizada', { exact: true })).toBeVisible({ timeout: 40_000 });
  const get = async url => {
    const result = await page.request.get(`${api}/api/optimization/${url}`, { headers: data.headers });
    expect(result.status()).toBe(200); return result.json();
  };
  const current = await get(`comparisons/${id}`);
  expect(current.executions.map(e => e.method)).toEqual(['FF', 'BF', 'WF']);
  const results = await Promise.all(current.executions.map(e => get(`comparisons/${id}/executions/${e.execution_id}`)));
  const order = await page.request.post(`${api}/api/orders`, { headers: data.headers,
    data: { id_cliente: 41, piezas: [{ ...data.materials[0], tipo_forma: 'RECTANGULO', cantidad: 1, width_mm: 10, height_mm: 10 }] } });
  expect(order.status()).toBe(201);
  const legacy = await page.request.post(`${api}/api/optimization/runs`, { headers: data.headers,
    data: { order_ids: [(await order.json()).id_pedido] } });
  expect(legacy.status()).toBe(201);
  const lines = (await legacy.text()).trim().split('\n').map(JSON.parse);
  expect(lines.at(-1).event).toBe('optimization_completed');
  const runId = lines[0].id_optimizacion;
  const ff = await get(`runs/${runId}`); expect(ff.metodo).toBe('FF'); expect(ff.completo).toBe(true);
  // Suspend browser observers while the disposable database is on historical revisions.
  await page.goto('about:blank');
  const migration = migrate();
  expect(migration).toMatchObject({
    result: 'PASS', previous_revision: 's2cmp01a1b2c', b02_revision: 's2cmp02d4e6f8',
    restored_revision: data.runtime.alembic_heads[0],
  });
  expect(migration.before_sha256).toEqual(migration.after_sha256);
  expect(await get(`comparisons/${id}`)).toEqual(current);
  for (let i = 0; i < results.length; i++) {
    expect(await get(`comparisons/${id}/executions/${current.executions[i].execution_id}`)).toEqual(results[i]);
  }
  expect(await get(`runs/${runId}`)).toEqual(ff);
  await page.goto('/'); await open(page);
  // Let the existing automatic recovery settle before testing explicit lookup.
  await expect(page.getByRole('tab')).toHaveCount(4);
  await expect(page.getByText('Comparación finalizada', { exact: true })).toBeVisible();
  await page.getByText('Consulta avanzada', { exact: true }).click();
  await page.getByLabel('Consultar trabajo guardado').fill(String(id));
  await page.getByRole('button', { name: 'Consultar', exact: true }).click();
  await expect(page.getByRole('tab')).toHaveCount(4);
  for (const name of ['First Fit', 'Best Fit', 'Worst Fit']) {
    const tab = page.getByRole('tab', { name: new RegExp(name) });
    await tab.click();
    const panel = page.locator(`[id="${await tab.getAttribute('aria-controls')}"]`);
    await expect(panel).toBeVisible();
    await panel.getByRole('button', { name: /Resultado/ }).click();
    await expect(panel.locator('[data-placement]')).toHaveCount(1);
    await capture(page, info, `b02-history-${name.replaceAll(' ', '-')}`, panel);
  }
  expect(await stock(page, data)).toEqual(inventory);
  expect(errors).toEqual([]);
  save(info, 'b02-migration.json', migration);
  save(info, 'b02-historical-comparison.json', { before: current, after: await get(`comparisons/${id}`), results });
  save(info, 'b02-historical-ff.json', { before: ff, after: await get(`runs/${runId}`) });
});

test('TA-043 B01 smoke: arranque real, comparison-v1 y runs legacy sin consumir stock', async ({ page }, info) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const openapi = await page.request.get(`${api}/openapi.json`);
  expect(openapi.status()).toBe(200);
  const paths = (await openapi.json()).paths;
  expect(paths['/api/optimization/comparisons']).toBeTruthy();
  expect(paths['/api/optimization/runs']).toBeTruthy();
  // B06 publishes v2 explicitly; existing v1/legacy behavior below stays intact.
  expect(paths['/api/optimization/comparisons-v2']).toBeTruthy();
  const data = await setup(page, 'single');
  const before = await stock(page, data);
  await login(page, data.actors.all, { comparative: true }); await open(page);
  await page.getByRole('checkbox', { name: new RegExp(`Pedido #${data.orders[0]}\\b`) }).check();
  const accepted = page.waitForResponse(r => new URL(r.url()).pathname === '/api/optimization/comparisons'
    && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Comparar con los tres motores', exact: true }).click();
  const response = await accepted;
  expect(response.status()).toBe(201);
  const comparison = await response.json();
  expect(comparison.profile).toBe('comparison-v1');
  expect(comparison.executions.map(e => e.method)).toEqual(['FF', 'BF', 'WF']);
  await expect(page.getByText('Comparación finalizada', { exact: true })).toBeVisible();
  await expect(page.getByRole('tab')).toHaveCount(4);
  const current = await (await page.request.get(`${api}/api/optimization/comparisons/${comparison.comparison_id}`,
    { headers: data.headers })).json();
  expect(current.terminal).toBe(true);
  for (const execution of current.executions) {
    const own = await page.request.get(`${api}/api/optimization/comparisons/${current.comparison_id}/executions/${execution.execution_id}`,
      { headers: data.headers });
    expect(own.status()).toBe(200);
    expect((await own.json()).result.metodo).toBe(execution.method);
    expect(execution.complete).toBe(true);
  }
  expect(await stock(page, data)).toEqual(before);
  save(info, 'b01-comparison-v1.json', current);
  await capture(page, info, 'b01-comparison-v1');
  await page.getByRole('button', { name: 'Liberar pedidos sin confirmar', exact: true }).click();
  await expect(page.getByText(new RegExp(`Trabajo #${current.comparison_id} liberado sin confirmar`))).toBeVisible();
  await page.goto('/first-fit-compatibility.html'); await open(page);
  await page.getByRole('checkbox', { name: new RegExp(`^#${data.orders[0]} ·`) }).check();
  await page.getByRole('button', { name: 'Revisar vidrios y piezas', exact: true }).click();
  const post = page.waitForResponse(r => new URL(r.url()).pathname === '/api/optimization/runs' && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Calcular distribución', exact: true }).click();
  const legacy = await post;
  expect(legacy.status()).toBe(201);
  const lines = (await legacy.text()).trim().split('\n').map(line => JSON.parse(line));
  expect(lines.at(-1).event).toBe('optimization_completed');
  const runId = lines[0].id_optimizacion;
  const result = await page.request.get(`${api}/api/optimization/runs/${runId}`, { headers: data.headers });
  expect(result.status()).toBe(200);
  const ff = await result.json();
  expect(ff.metodo).toBe('FF'); expect(ff.completo).toBe(true);
  await expect(page.getByRole('heading', { name: 'Resultado del corte' })).toBeVisible();
  expect(await stock(page, data)).toEqual(before);
  save(info, 'b01-runs-legacy.json', ff);
  await capture(page, info, 'b01-runs-legacy');
  expect(errors).toEqual([]);
});

test('comparar tres motores, revisar fases y solicitud, elegir BF y confirmar una sola vez', async ({ page }, info) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  const data = await setup(page, 'combined', { createOrders: false });
  for (let i = 0; i < 2; i++) {
    const created = await page.request.post(`${api}/api/orders`, { headers: data.headers, data: { id_cliente: 41, piezas: [
      { ...data.materials[0], tipo_forma: 'RECTANGULO', cantidad: 2, width_mm: 50, height_mm: 20 },
      { ...data.materials[1], tipo_forma: 'CIRCUNFERENCIA', cantidad: 1, radius_mm: 10 },
      { ...data.materials[1], tipo_forma: 'POLIGONO_CONVEXO', cantidad: 1, vertices_mm: [[0, 0], [20, 0], [0, 20]] },
    ] } });
    expect(created.status()).toBe(201);
    data.orders.push((await created.json()).id_pedido);
  }
  const before = await stock(page, data);
  await login(page, data.actors.all, { comparative: true }); await open(page);
  for (const id of data.orders) await page.getByRole('checkbox', { name: new RegExp(`Pedido #${id}\\b`) }).check();
  const accepted = page.waitForResponse(r => new URL(r.url()).pathname === '/api/optimization/comparisons' && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Comparar con los tres motores', exact: true }).click();
  const response = await accepted;
  expect(response.status()).toBe(201);
  const current = await response.json(), path = `${api}/api/optimization/comparisons/${current.comparison_id}`;
  await expect(page.getByRole('tab')).toHaveCount(4);
  await expect(page.getByText('Comparación finalizada', { exact: true })).toBeVisible();
  const stream = await page.request.get(path + '/events', { headers: data.headers });
  expect(stream.status()).toBe(200);
  const events = (await stream.text()).trim().split('\n').map(line => JSON.parse(line));
  expect(events.filter(e => e.event === 'engine_ready')).toHaveLength(3);
  expect(events.findIndex(e => e.event === 'engine_started')).toBeGreaterThan(events.map(e => e.event).lastIndexOf('engine_ready'));
  for (const method of ['FF', 'BF', 'WF']) {
    const own = events.filter(e => e.method === method), names = own.map(e => e.event);
    expect(names.indexOf('piece_ready')).toBeLessThan(names.indexOf('ordering_ready'));
    expect(names.indexOf('ordering_ready')).toBeLessThan(names.indexOf('piece_placed'));
    expect(new Set(own.map(e => e.execution_id)).size).toBe(1);
  }
  const first = page.getByRole('tabpanel', { name: /First Fit/ });
  await first.getByRole('button', { name: /Máscaras/ }).click();
  await expect(first.locator('[data-mask-ref]')).toHaveCount(1);
  await capture(page, info, 'mascaras-first-fit', first);
  await first.getByRole('button', { name: /Orden de piezas/ }).click();
  await expect(first.getByRole('heading', { name: 'Orden de procesamiento' })).toBeVisible();
  await capture(page, info, 'orden-first-fit', first);
  await first.getByRole('button', { name: /Giros y colocación/ }).click();
  await expect(first.locator('[data-mask-ref]')).toHaveCount(1);
  await first.getByRole('button', { name: 'Pausar vista' }).click();
  await page.getByRole('tab', { name: /Worst Fit/ }).click();
  await page.getByRole('tab', { name: /First Fit/ }).click();
  await expect(first.getByRole('button', { name: 'Reanudar vista' })).toBeVisible();
  await page.getByText(/Piezas y medidas solicitadas/).click();
  await expect(page.getByText('Medidas guardadas del pedido').first()).toBeVisible();
  await expect(page.locator('.comparison-request-grid article')).toHaveCount(6);
  await capture(page, info, 'solicitud-original', page.locator('.comparison-request'));
  await page.getByText(/Piezas y medidas solicitadas/).click();
  await page.getByRole('tab', { name: 'Comparación', exact: true }).click();
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Confirmar distribución elegida' })).toBeDisabled();
  expect(await stock(page, data)).toEqual(before);
  await page.getByLabel('Elegir Best Fit', { exact: true }).click();
  await expect(page.getByLabel('Elegir Best Fit', { exact: true })).toBeChecked();
  await expect(page.getByRole('button', { name: 'Confirmar distribución elegida' })).toBeEnabled();
  expect(await stock(page, data)).toEqual(before);
  await capture(page, info, 'comparacion-antes-de-confirmar');
  const selected = await (await page.request.get(path, { headers: data.headers })).json();
  const best = selected.executions.find(e => e.method === 'BF');
  expect(selected.selected_execution_id).toBe(best.execution_id);
  const nextOrder = await page.request.post(`${api}/api/orders`, { headers: data.headers, data: { id_cliente: 41,
    piezas: [{ ...data.materials[0], tipo_forma: 'RECTANGULO', cantidad: 1, width_mm: 10, height_mm: 10 }] } });
  expect(nextOrder.status()).toBe(201);
  const nextId = (await nextOrder.json()).id_pedido;
  await page.getByRole('button', { name: 'Confirmar distribución elegida' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Confirmar corte', exact: true }).click();
  await expect(page.getByText(new RegExp(`Trabajo #${current.comparison_id} confirmado`))).toBeVisible();
  await expect(page.getByText(new RegExp(`Trabajo #${current.comparison_id} confirmado`))).toBeInViewport();
  await expect(page.getByRole('tab')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Pedidos pendientes', exact: true })).toBeFocused();
  for (const id of data.orders) await expect(page.getByRole('checkbox', { name: new RegExp(`Pedido #${id}\\b`) })).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: new RegExp(`Pedido #${nextId}\\b`) })).toBeVisible();
  await capture(page, info, 'confirmacion-limpia-pedidos-pendientes');
  await page.reload(); await open(page);
  await expect(page.getByRole('tab')).toHaveCount(0);
  await page.getByText('Consulta avanzada', { exact: true }).click();
  await page.getByLabel('Consultar trabajo guardado').fill(String(current.comparison_id));
  await page.getByRole('button', { name: 'Consultar', exact: true }).click();
  await expect(page.getByText('Corte confirmado', { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Comparación', exact: true }).click();
  await expect(page.getByLabel('Elegir Best Fit', { exact: true })).toBeChecked();
  const done = await (await page.request.get(path, { headers: data.headers })).json();
  expect(done.confirmation.method).toBe('BF');
  expect(done.confirmed).toBe(true);
  expect(done.requested_pieces).toEqual(current.requested_pieces);
  await page.getByText(/Piezas y medidas solicitadas/).click();
  await expect(page.locator('.comparison-request-grid article')).toHaveCount(6);
  await expect(page.getByText('Medidas guardadas del pedido').first()).toBeVisible();
  save(info, 'comparison-events.json', events);
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await page.getByRole('button', { name: 'Preparar otro trabajo', exact: true }).click();
  await page.getByRole('checkbox', { name: new RegExp(`Pedido #${nextId}\\b`) }).check();
  const newRequest = page.waitForResponse(r => new URL(r.url()).pathname === '/api/optimization/comparisons' && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Comparar con los tres motores', exact: true }).click();
  const newResponse = await newRequest;
  expect(newResponse.status()).toBe(201);
  const newComparison = await newResponse.json();
  expect(newComparison.comparison_id).not.toBe(current.comparison_id);
  await expect(page.getByText('Comparación finalizada', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Liberar pedidos sin confirmar', exact: true }).click();
  await expect(page.getByText(new RegExp(`Trabajo #${newComparison.comparison_id} liberado sin confirmar`))).toBeVisible();
  await expect(page.getByRole('tab')).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: new RegExp(`Pedido #${nextId}\\b`) })).not.toBeChecked();
});

test('FF falla al persistir y BF se confirma una vez, regresando al listado', async ({ page }, info) => {
  const data = await setup(page, 'ff-save-failure');
  const before = await stock(page, data);
  await login(page, data.actors.all, { comparative: true }); await open(page);
  await page.getByRole('checkbox', { name: new RegExp(`Pedido #${data.orders[0]}\\b`) }).check();
  const started = page.waitForResponse(r => new URL(r.url()).pathname === '/api/optimization/comparisons' && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Comparar con los tres motores' }).click();
  const current = await (await started).json(), path = `${api}/api/optimization/comparisons/${current.comparison_id}`;
  await expect(page.getByText('Comparación finalizada', { exact: true })).toBeVisible();
  await expect(page.getByText(/No se pudo guardar el resultado de este motor/)).toBeVisible();
  expect(await stock(page, data)).toEqual(before);
  await page.getByRole('tab', { name: 'Comparación', exact: true }).click();
  await expect(page.getByLabel('Elegir First Fit', { exact: true })).toBeDisabled();
  await page.getByLabel('Elegir Best Fit', { exact: true }).click();
  await expect(page.getByLabel('Elegir Best Fit', { exact: true })).toBeChecked();
  await expect(page.getByRole('button', { name: 'Confirmar distribución elegida' })).toBeEnabled();
  await capture(page, info, 'ff-fallido-bf-elegido');
  let confirmations = 0;
  page.on('request', request => { if (request.url() === path + '/confirm' && request.method() === 'POST') confirmations++; });
  const confirmed = page.waitForResponse(response => response.url() === path + '/confirm' && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Confirmar distribución elegida' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Confirmar corte', exact: true }).dblclick();
  const response = await confirmed;
  expect(response.status()).toBe(200);
  await expect(page.getByText(new RegExp(`Trabajo #${current.comparison_id} confirmado`))).toBeVisible();
  await expect(page.getByText(new RegExp(`Trabajo #${current.comparison_id} confirmado`))).toBeInViewport();
  await expect(page.getByRole('tab')).toHaveCount(0);
  expect(confirmations).toBe(1);
  const after = await stock(page, data);
  expect(after.sheets[0].cantidad).toBe(before.sheets[0].cantidad - 1);
  const replay = await page.request.post(path + '/confirm', { headers: { ...data.headers,
    'Idempotency-Key': response.request().headers()['idempotency-key'] }, data: response.request().postDataJSON() });
  expect(replay.status()).toBe(200);
  expect(await replay.json()).toEqual(await response.json());
  expect(await stock(page, data)).toEqual(after);
  const recovered = await (await page.request.get(path, { headers: data.headers })).json();
  expect(recovered.confirmation.method).toBe('BF');
  expect(recovered.executions.find(e => e.method === 'FF').failure_code).toBe('RESULT_SAVE_FAILED');
  await capture(page, info, 'confirmacion-parcial-limpia');
});

test('rotación real de 90 grados y movimiento reducido sin ejecutar otro trabajo al cambiar pestañas', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const data = await setup(page, 'rotated');
  await login(page, data.actors.all, { comparative: true }); await open(page);
  await page.getByRole('checkbox', { name: new RegExp(`Pedido #${data.orders[0]}\\b`) }).check();
  let posts = 0;
  page.on('request', r => { if (new URL(r.url()).pathname === '/api/optimization/comparisons' && r.method() === 'POST') posts++; });
  await page.getByRole('button', { name: 'Comparar con los tres motores' }).click();
  await expect(page.getByText('Comparación finalizada', { exact: true })).toBeVisible();
  for (const name of ['First Fit', 'Best Fit', 'Worst Fit']) {
    await page.getByRole('tab', { name: new RegExp(name) }).click();
    const panel = page.getByRole('tabpanel', { name: new RegExp(name) });
    await panel.getByRole('button', { name: /Giros y colocación/ }).click();
    await expect(panel.getByRole('img', { name: /90 grados/ })).toBeVisible();
    await expect(panel.locator('[data-mask-angle]')).toHaveAttribute('data-mask-angle', /^90(?:\.0+)?$/);
    expect(await panel.locator('.comparison-turning-shape').evaluate(e => getComputedStyle(e).transitionDuration)).toBe('0s');
    await capture(page, info, `giro-real-${name.toLowerCase().replaceAll(' ', '-')}`, panel);
  }
  const firstTab = page.getByRole('tab', { name: /First Fit/ });
  await firstTab.focus(); await page.keyboard.press('End');
  await expect(page.getByRole('tab', { name: 'Comparación', exact: true })).toBeFocused();
  await page.keyboard.press('Home');
  await expect(firstTab).toBeFocused();
  expect(posts).toBe(1);
});

test('consulta sin permisos de ejecución recupera resultados sin permitir elección ni consumo', async ({ page }) => {
  const data = await setup(page, 'single');
  const created = await page.request.post(`${api}/api/optimization/comparisons`, { headers: { ...data.headers, 'Idempotency-Key': `view-only-${Date.now()}` }, data: { order_ids: data.orders } });
  expect(created.status()).toBe(201);
  const comparison = await created.json();
  const url = `${api}/api/optimization/comparisons/${comparison.comparison_id}`;
  const foreign = await loginApi(page.request, data.actors.view);
  expect((await page.request.get(url, { headers: foreign })).status()).toBe(404);
  await expect.poll(async () => (await (await page.request.get(url, { headers: data.headers })).json()).terminal,
    { timeout: 25_000 }).toBe(true);

  // A read-only owner can recover its own comparison after losing execution rights.
  const session = await page.request.get(`${api}/api/auth/me`, { headers: data.headers });
  expect(session.status()).toBe(200);
  const { rol } = await session.json();
  const roles = await page.request.get(`${api}/api/roles`, { headers: data.headers });
  expect(roles.status()).toBe(200);
  const ownerRole = (await roles.json()).find(role => role.nombre === rol);
  expect(ownerRole?.nombre).toMatch(/^E2E-all-/);
  const reduced = await page.request.put(`${api}/api/roles/${ownerRole.id_rol}/permissions`, {
    headers: data.headers, data: { permisos: ['optimization.view'] },
  });
  expect(reduced.status()).toBe(200);
  await login(page, data.actors.all, { comparative: true }); await open(page);
  await page.getByText('Consulta avanzada', { exact: true }).click();
  await page.getByLabel('Consultar trabajo guardado').fill(String(comparison.comparison_id));
  await page.getByRole('button', { name: 'Consultar', exact: true }).click();
  await expect(page.getByText('Comparación finalizada', { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Comparación', exact: true }).click();
  await expect(page.getByRole('radio')).toHaveCount(3);
  for (const radio of await page.getByRole('radio').all()) await expect(radio).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Comparar con los tres motores' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Confirmar distribución elegida' })).toHaveCount(0);
  const rejected = await page.request.put(`${url}/selection`, {
    headers: data.headers, data: { execution_id: comparison.executions[0].execution_id, expected_version: comparison.version } });
  expect(rejected.status()).toBe(403);
});
