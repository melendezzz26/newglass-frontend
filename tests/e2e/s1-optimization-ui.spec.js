import { test, expect } from '@playwright/test';
import { stockKey } from '../../src/features/optimization/runContract.js';
import { api, save, capture, loginApi, setup, login, open, stock, orderStates, run, confirm } from './optimizationRealSupport.js';

const browserErrors = new WeakMap();
test.beforeEach(({ page }) => {
  const errors = []; browserErrors.set(page, errors);
  page.on('pageerror', error => errors.push(error.message));
});
test.afterEach(({ page }, info) => {
  save(info, 'browser-errors.json', browserErrors.get(page));
  expect(browserErrors.get(page)).toEqual([]);
});

test('S1-01 vista previa real conserva pendiente, permite First Fit y confirma con trazabilidad', async ({ page }, info) => {
  const data = await setup(page, 'single');
  const before = await stock(page, data);
  await login(page, data.actors.all);
  await page.goto('/hu015-compatibility.html'); await open(page);
  await page.getByRole('button', { name: new RegExp(`Pedido #${data.orders[0]}\\b`) }).click();
  await page.getByRole('button', { name: 'Preparar vista previa', exact: true }).click();
  await expect(page.getByLabel('Pieza del pedido')).toBeEnabled();
  await expect(page.locator('dd').getByText('Pendiente', { exact: true })).toBeVisible();
  const detail = await page.request.get(`${api}/api/orders/${data.orders[0]}`, { headers: data.headers });
  const order = await detail.json();
  const repeated = await page.request.post(`${api}/api/optimization/start`, {
    headers: data.headers, data: { id_pedido: order.id_pedido },
  });
  expect(repeated.status()).toBe(200);
  expect(await repeated.json()).toEqual({ id_pedido: order.id_pedido, estado: 'PENDIENTE' });
  await page.getByLabel('Pieza del pedido').selectOption(String(order.piezas[0].id_pieza));
  const raster = page.waitForResponse(r => r.url() === `${api}/api/optimization/rasterize`
    && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Ver pieza', exact: true }).click();
  expect((await raster).status()).toBe(200);
  await expect(page.getByRole('img', { name: `Detalle del corte de la pieza #${order.piezas[0].id_pieza}` })).toBeVisible();
  expect(await orderStates(page, data)).toEqual(['PENDIENTE']);
  expect(await stock(page, data)).toEqual(before);
  await page.goto('/first-fit-compatibility.html'); await open(page);
  const { result } = await run(page, data, info);
  expect(result.completo).toBe(true);
  expect(await orderStates(page, data)).toEqual(['OPTIMIZADO']);
  expect(await stock(page, data)).toEqual(before);
  await confirm(page, data, result, info);
  expect(await orderStates(page, data)).toEqual(['CONFIRMADO']);
  const history = await page.request.get(`${api}/api/inventory/planchas/${data.sheets[0]}/movimientos`, { headers: data.headers });
  expect(history.status()).toBe(200);
  expect((await history.json()).some(m => m.tipo_evento === 'CONSUMO_OPTIMIZACION'
    && m.id_optimizacion === result.id_optimizacion)).toBe(true);
});

test('E2E1 N=1 real: progreso, placements, métricas, confirmación, stock y pedido', async ({ page }, info) => {
  const data = await setup(page, 'single'); await login(page, data.actors.all); await open(page);
  const { result, events } = await run(page, data, info);
  expect(result.completo).toBe(true); expect(result.metrics_available).toBe(true);
  const names = new Set(events.map(e => e.event));
  for (const name of ['optimization_started', 'group_started', 'piece_started', 'piece_placed', 'group_completed', 'metrics_calculated', 'optimization_completed',
    'preparation_started', 'piece_ready', 'preparation_completed', 'orientation_testing', 'source_selected']) expect(names.has(name)).toBe(true);
  await expect(page.getByRole('heading', { name: 'Resultado del corte' })).toBeVisible();
  const after = await confirm(page, data, result, info);
  expect(after.sheets[0].cantidad).toBe(0);
  const repeated = await page.request.post(`${api}/api/optimization/runs/${result.id_optimizacion}/confirm`, { headers: data.headers });
  expect(repeated.status()).toBe(409); expect(await stock(page, data)).toEqual(after);
  await page.getByRole('button', { name: 'Registro de pedidos', exact: true }).click();
  // The list prioritizes pending orders; a confirmed order may be on another page.
  await page.getByLabel('Estado', { exact: true }).selectOption('CONFIRMADO');
  await page.getByRole('button', { name: 'Aplicar filtros', exact: true }).click();
  const orderRow = page.getByRole('row', { name: new RegExp(`^#${data.orders[0]}\\b`) });
  await expect(orderRow).toContainText('Confirmado');
  await capture(page, info, 'orders-confirmed', orderRow);
  await page.getByRole('button', { name: 'Gestión de inventario', exact: true }).click();
  const history = page.getByRole('button', { name: `Ver historial de plancha #${data.sheets[0]}`, exact: true });
  const sheetRow = page.getByRole('row').filter({ has: history });
  await expect(sheetRow.getByRole('cell').nth(3)).toHaveText('0');
  await expect(sheetRow).toContainText('Inactivo');
  await capture(page, info, 'inventory-updated', sheetRow);
  await history.click();
  const dialog = page.getByRole('dialog', { name: `Historial de movimientos · Plancha #${data.sheets[0]}` });
  await expect(dialog.getByRole('heading', { name: 'Consumo por optimización' })).toBeVisible();
  await capture(page, info, 'inventory-movement', dialog);
});
test('E2E2 multipedido real: una corrida confirma todos', async ({ page }, info) => {
  const data = await setup(page, 'multiple'); await login(page, data.actors.all); await open(page);
  const { result } = await run(page, data, info);
  expect(result.order_ids).toEqual(data.orders);
  expect(new Set(result.placements.map(p => p.id_pedido))).toEqual(new Set(data.orders));
  await confirm(page, data, result, info);
});
test('E2E3 multimaterial real: layouts y métricas separados', async ({ page }, info) => {
  const data = await setup(page, 'multimaterial'); await login(page, data.actors.all); await open(page);
  const { result } = await run(page, data, info);
  expect(result.groups).toHaveLength(2); expect(result.materials_used).toHaveLength(2);
  for (const material of data.materials) {
    await page.getByLabel('Vidrio del resultado').selectOption(`${material.id_tipo_vidrio}:${material.espesor_mm}`);
    await expect(page.locator('[data-placement]')).toHaveCount(1);
    await capture(page, info, `material-${material.id_tipo_vidrio}`);
  }
  await confirm(page, data, result, info);
});
test('E2E4 plancha multiunidad real: 3 placements consumen 2 unidades', async ({ page }, info) => {
  const data = await setup(page, 'multiunit'); await login(page, data.actors.all); await open(page);
  const { result } = await run(page, data, info);
  expect(result.placements.map(p => p.unit_index)).toEqual([1, 2, 3]);
  expect(result.materials_used.map(stockKey)).toEqual([`PLANCHA:${data.sheets[0]}:1`, `PLANCHA:${data.sheets[0]}:2`]);
  await expect(page.locator('[data-placement]')).toHaveCount(2);
  await page.getByLabel('Plancha o retazo', { exact: true }).selectOption(`PLANCHA:${data.sheets[0]}:2`);
  await expect(page.locator('[data-placement]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Ver en 3D', exact: true }).click();
  await expect(page.locator('[data-piece-3d]')).toHaveCount(1);
  const slider = page.getByRole('slider', { name: 'Giro horizontal de la vista 3D' });
  await slider.focus(); await page.keyboard.press('End'); await expect(slider).toHaveAttribute('aria-valuenow', '180');
  await capture(page, info, '3d-unit2');
  await page.getByRole('button', { name: 'Ver en 2D', exact: true }).click();
  await page.getByRole('button', { name: 'Acercar 2D', exact: true }).click();
  await expect(page.getByLabel('Ampliación 2D')).toHaveText('150 %');
  const after = await confirm(page, data, result, info); expect(after.sheets[0].cantidad).toBe(2);
});
test('E2E5 retazo primero real: dos piezas consumen un retazo una sola vez', async ({ page }, info) => {
  const data = await setup(page, 'remnant'); await login(page, data.actors.all); await open(page);
  const { result } = await run(page, data, info);
  expect(result.placements.every(p => p.material_source === 'RETAZO' && p.material_id === data.remnants[0])).toBe(true);
  const after = await confirm(page, data, result, info);
  expect(after.remnants[0].estado).toBe(false); expect(after.sheets[0].cantidad).toBe(1);
});
test('E2E6 SIN_SOLUCION real: diagnóstico, pedidos PENDIENTE y stock intacto', async ({ page }, info) => {
  const data = await setup(page, 'incomplete'); await login(page, data.actors.all); await open(page);
  const { result, before } = await run(page, data, info);
  expect(result.estado).toBe('SIN_SOLUCION'); expect(result.completo).toBe(false); expect(result.confirmable).toBe(false);
  expect(result.placements).toHaveLength(1); expect(result.unplaced_units).toHaveLength(1);
  expect(await orderStates(page, data)).toEqual(['PENDIENTE']); expect(await stock(page, data)).toEqual(before);
  save(info, 'stock-after.json', await stock(page, data));
  save(info, 'orders-after.json', { order_ids: data.orders, states: await orderStates(page, data) });
  await expect(page.getByRole('button', { name: 'Confirmar corte', exact: true })).toHaveCount(0);
  await capture(page, info, 'sin-solucion');
});
test('E2E7 409 real: stock cambiado, feedback y ninguna confirmación parcial', async ({ page }, info) => {
  const data = await setup(page, 'conflict'); await login(page, data.actors.all); await open(page);
  const { result } = await run(page, data, info);
  const change = await page.request.patch(`${api}/api/inventory/planchas/${data.sheets[0]}`, { headers: data.headers, data: { cantidad: 0 } });
  expect(change.status()).toBe(200);
  const before = await stock(page, data);
  save(info, 'conflict-stock-before.json', before);
  await page.getByRole('button', { name: 'Confirmar corte', exact: true }).click();
  const post = page.waitForResponse(r => r.url().endsWith(`/runs/${result.id_optimizacion}/confirm`) && r.request().method() === 'POST');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Confirmar corte', exact: true }).click();
  const response = await post; expect(response.status()).toBe(409);
  save(info, 'conflict.json', await response.json());
  await expect(page.getByText(/El inventario cambió/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirmar corte', exact: true })).toBeDisabled();
  expect(await orderStates(page, data)).toEqual(['OPTIMIZADO']); expect(await stock(page, data)).toEqual(before);
  save(info, 'conflict-stock-after.json', await stock(page, data));
  save(info, 'orders-after.json', { order_ids: data.orders, states: await orderStates(page, data) });
  const movements = await page.request.get(`${api}/api/inventory/planchas/${data.sheets[0]}/movimientos`, { headers: data.headers });
  expect(movements.status()).toBe(200);
  // El backend registra el ajuste manual de cantidad (AJUSTE_CANTIDAD) hecho arriba para forzar el
  // 409; lo que no debe existir es ningún consumo de la optimización rechazada.
  const recorded = await movements.json();
  expect(recorded.map(m => m.tipo_evento)).toEqual(['AJUSTE_CANTIDAD']);
  expect(recorded.filter(m => m.id_optimizacion !== null || m.tipo_evento === 'CONSUMO_OPTIMIZACION')).toEqual([]);
  save(info, 'movements.json', await movements.json());
  await capture(page, info, '409');
});
test('E2E8 RBAC real: sin view, view, execute y confirm independientes', async ({ page }, info) => {
  const data = await setup(page, 'rbac');
  await login(page, data.actors.none);
  await expect(page.getByRole('button', { name: 'Optimización', exact: true })).toHaveCount(0);
  const none = await loginApi(page.request, data.actors.none);
  expect((await page.request.get(`${api}/api/optimization/runs/1`, { headers: none })).status()).toBe(403);
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
  await login(page, data.actors.execute); await open(page);
  const { result } = await run(page, data, info);
  await expect(page.getByRole('button', { name: 'Confirmar corte', exact: true })).toHaveCount(0);
  const execute = await loginApi(page.request, data.actors.execute);
  expect((await page.request.post(`${api}/api/optimization/runs/${result.id_optimizacion}/confirm`, { headers: execute })).status()).toBe(403);
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
  await login(page, data.actors.view); await open(page);
  await expect(page.getByRole('button', { name: 'Revisar vidrios y piezas', exact: true })).toHaveCount(0);
  await page.getByLabel('Número de trabajo', { exact: true }).fill(String(result.id_optimizacion));
  await page.getByRole('button', { name: 'Consultar resultado', exact: true }).click();
  await expect(page.getByText('No se encontró la optimización.', { exact: true })).toBeVisible();
  const view = await loginApi(page.request, data.actors.view);
  expect((await page.request.get(`${api}/api/optimization/runs/${result.id_optimizacion}`, { headers: view })).status()).toBe(404);
  expect((await page.request.post(`${api}/api/optimization/runs`, { headers: view, data: { order_ids: data.orders } })).status()).toBe(403);
  await capture(page, info, 'view-only');
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
  await login(page, data.actors.confirm); await open(page);
  await page.getByLabel('Número de trabajo', { exact: true }).fill(String(result.id_optimizacion));
  await page.getByRole('button', { name: 'Consultar resultado', exact: true }).click();
  await expect(page.getByText('No se encontró la optimización.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirmar corte', exact: true })).toHaveCount(0);
  const confirmation = await loginApi(page.request, data.actors.confirm);
  expect((await page.request.post(`${api}/api/optimization/runs/${result.id_optimizacion}/confirm`,
    { headers: confirmation })).status()).toBe(404);
  expect(await orderStates(page, data)).toEqual(['OPTIMIZADO']);
});
test('E2E9 rotación real: contorno orientado se traduce una sola vez en 2D y 3D', async ({ page }, info) => {
  const data = await setup(page, 'rotated'); await login(page, data.actors.all); await open(page);
  const { result } = await run(page, data, info);
  expect(Number(result.placements[0].rotation_deg)).toBe(90);
  expect(result.placements[0].geometria).toEqual({ type: 'RECTANGULO', width_mm: 40, height_mm: 70 });
  const placed = page.locator('[data-placement]');
  await expect(placed).toHaveAttribute('transform', `translate(${result.placements[0].x_mm} ${result.placements[0].y_mm})`);
  await expect(placed.locator('rect')).toHaveAttribute('width', '40');
  await expect(placed.locator('rect')).toHaveAttribute('height', '70');
  expect(await placed.evaluate(e => e.outerHTML)).not.toContain('rotate(');
  await page.getByRole('button', { name: 'Ver en 3D', exact: true }).click();
  await expect(page.locator('[data-piece-3d]')).toHaveCount(1);
  await capture(page, info, 'oriented-3d');
  await confirm(page, data, result, info);
});

test('E2E10 CA-28 conjunto: dos pedidos, dos materiales, cantidad y unidades físicas reales', async ({ page }, info) => {
  const data = await setup(page, 'combined'); await login(page, data.actors.all); await open(page);
  const { result } = await run(page, data, info);
  expect(result.order_ids).toEqual(data.orders); expect(data.orders).toHaveLength(2);
  expect(result.groups).toHaveLength(2); expect(result.placed_units).toBe(6); expect(result.completo).toBe(true);
  expect(new Set(result.placements.map(p => p.id_pedido))).toEqual(new Set(data.orders));
  expect(result.materials_used.map(stockKey)).toEqual([
    `PLANCHA:${data.sheets[0]}:1`, `PLANCHA:${data.sheets[0]}:2`, `PLANCHA:${data.sheets[1]}:1`,
  ]);
  await page.getByLabel('Plancha o retazo', { exact: true }).selectOption(`PLANCHA:${data.sheets[0]}:2`);
  await expect(page.locator('[data-placement]')).toHaveCount(2);
  const after = await confirm(page, data, result, info);
  expect(after.sheets.map(s => s.cantidad)).toEqual([0, 0]);
});

test('E2E11 comercial: pedido UI, 8/8 a 1 mm, cámara XYZ, merma, confirmación y origen del retazo', async ({ page }, info) => {
  const data = await setup(page, 'commercial', { createOrders: false });
  await login(page, data.actors.all);
  await page.getByRole('button', { name: 'Registro de pedidos', exact: true }).click();
  await page.getByRole('button', { name: 'Nuevo pedido', exact: true }).click();
  await page.getByLabel('Nombre del cliente').fill('Vidrios Norte');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await page.getByRole('button', { name: 'Seleccionar Vidrios Norte' }).click();
  await page.getByLabel('Tipo de vidrio', { exact: true }).selectOption(String(data.materials[0].id_tipo_vidrio));
  await page.getByLabel('Espesor del vidrio (mm)', { exact: true }).selectOption('6');
  await page.getByLabel('Ancho (mm)', { exact: true }).fill('600');
  await page.getByLabel('Alto (mm)', { exact: true }).fill('800');
  await page.getByLabel('Cantidad', { exact: true }).fill('8');
  const created = page.waitForResponse(r => r.url() === `${api}/api/orders` && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Guardar pedido', exact: true }).click();
  const creation = await created;
  expect(creation.status()).toBe(201);
  data.orders = [(await creation.json()).id_pedido];
  await page.getByRole('button', { name: `Editar pedido ${data.orders[0]}`, exact: true }).click();
  await page.getByRole('button', { name: /Bronce comercial.*6 mm.*8 piezas.*Completo/ }).click();
  await expect(page.getByLabel('Espesor del vidrio (mm)', { exact: true })).toHaveValue('6');
  await page.getByRole('button', { name: 'Guardar cambios', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await open(page);
  const { result, before } = await run(page, data, info);
  expect(result.placed_units).toBe(8); expect(result.confirmable).toBe(true);
  await capture(page, info, 'commercial-2d', page.getByRole('region', { name: 'Distribución de piezas', exact: true }));
  expect(Number(result.configuracion.resolucion_raster_mm)).toBe(1);
  expect(Number(result.metrics.area_piezas_colocadas_mm2)).toBe(3840000);
  expect(Number(result.metrics.retazo_recuperable_mm2)).toBe(1926000);
  expect(Number(result.metrics.merma_mm2)).toBe(1296000);
  await expect(page.locator('[data-placement]')).toHaveCount(8);
  await expect(page.locator('[data-recoverable-region]')).toHaveCount(1);
  await page.getByText('Leyenda y precisión del patrón', { exact: true }).click();
  await expect(page.getByRole('list', { name: 'Leyenda de aprovechamiento' })).toContainText('aproximada');
  await expect(page.getByText('Área aprovechada', { exact: true })).toBeVisible();
  await expect(page.getByText('Retazo reutilizable', { exact: true })).toBeVisible();
  await expect(page.getByText('Merma no reutilizable', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Ver en 3D', exact: true }).click();
  await expect(page.locator('[data-piece-3d]')).toHaveCount(8);
  const camera = page.getByRole('slider', { name: 'Giro horizontal de la vista 3D' });
  await camera.focus(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('PageDown');
  await expect(page.getByLabel('Altura de cámara (Z)')).toHaveValue('43');
  await page.keyboard.press('Shift+ArrowRight');
  await page.getByRole('button', { name: 'Acercar 3D', exact: true }).click();
  await expect(page.getByLabel('Ampliación 3D')).toHaveText('150 %');
  await page.getByRole('button', { name: 'Vista superior', exact: true }).click();
  await expect(page.getByLabel('Altura de cámara (Z)')).toHaveValue('90');
  await page.getByRole('button', { name: 'Vista en perspectiva', exact: true }).click();
  await page.getByRole('button', { name: 'Centrar corte', exact: true }).click();
  await page.getByRole('button', { name: 'Restablecer vista', exact: true }).click();
  expect(await camera.evaluate(element => getComputedStyle(element).touchAction)).toBe('none');
  await camera.scrollIntoViewIfNeeded();
  const viewport = await camera.boundingBox();
  await page.mouse.move(viewport.x + viewport.width / 2, viewport.y + viewport.height / 2);
  await page.mouse.down(); await page.mouse.move(viewport.x + viewport.width / 2 + 50, viewport.y + viewport.height / 2 + 25); await page.mouse.up();
  await expect(page.getByLabel('Altura de cámara (Z)')).not.toHaveValue('48');
  await page.getByRole('button', { name: 'Desplazar', exact: true }).click();
  await page.mouse.move(viewport.x + viewport.width / 2, viewport.y + viewport.height / 2);
  await page.mouse.down(); await page.mouse.move(viewport.x + viewport.width / 2 + 30, viewport.y + viewport.height / 2); await page.mouse.up();
  await page.getByRole('button', { name: 'Restablecer vista', exact: true }).click();
  await capture(page, info, 'commercial-3d', page.getByRole('region', { name: 'Vista 3D del resultado' }));
  expect(await stock(page, data)).toEqual(before);
  const responsePromise = page.waitForResponse(r => r.url().endsWith(`/runs/${result.id_optimizacion}/confirm`) && r.request().method() === 'POST');
  await confirm(page, data, result, info);
  const receipt = await (await responsePromise).json();
  expect(receipt.remnants_created).toHaveLength(1);
  const remnant = receipt.remnants_created[0];
  const list = await page.request.get(`${api}/api/inventory/retazos`, { headers: data.headers });
  const saved = (await list.json()).find(r => r.id_retazo === remnant.id_retazo);
  expect(saved.id_ejecucion_origen).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Gestión de inventario', exact: true }).click();
  await page.getByRole('tab', { name: 'Retazos', exact: true }).click();
  await page.getByRole('button', { name: `Ver historial de retazo ${saved.codigo}`, exact: true }).click();
  const history = page.getByRole('dialog');
  await expect(history.getByText('Corte optimizado', { exact: true })).toBeVisible();
  await expect(history.getByText(`Plancha #${data.sheets[0]} · unidad 1`, { exact: true })).toBeVisible();
  await expect(history.getByRole('img', { name: `Vista previa 2D del retazo ${saved.codigo}` })).toBeVisible();
  await capture(page, info, 'commercial-remnant', history);
  save(info, 'commercial-origin.json', { id_retazo: saved.id_retazo, codigo: saved.codigo, id_ejecucion_origen: saved.id_ejecucion_origen, origin: await (await page.request.get(`${api}/api/inventory/retazos/${saved.id_retazo}/origen`, { headers: data.headers })).json(), geometry: saved.geometria });
  const recalculations = [];
  page.on('request', request => { if (request.method() === 'POST' && request.url().endsWith('/optimization/runs')) recalculations.push(request); });
  await history.getByRole('button', { name: 'Ver corte de origen', exact: true }).click();
  await expect(page.getByText('Corte ya confirmado.', { exact: true })).toBeVisible();
  await expect(page.locator('[data-placement]')).toHaveCount(8);
  expect(recalculations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
