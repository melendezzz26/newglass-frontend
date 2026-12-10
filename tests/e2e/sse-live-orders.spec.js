// Observación docente: los pedidos se actualizan por notificaciones del servidor (SSE), sin
// sondeo periódico ni botón «Actualizar resultado». Dos usuarios: un administrador mira la
// comparación y un operario registra un pedido desde otra sesión.
import { test, expect } from '@playwright/test';

const apiOrigin = 'http://127.0.0.1:8017';

async function apiLogin(request, username, password) {
  const response = await request.post(`${apiOrigin}/api/auth/login`, { data: { username, password } });
  expect(response.ok()).toBeTruthy();
  return (await response.json()).access_token;
}

test('un pedido de otro usuario aparece en vivo y sin consultas periódicas', async ({ page, baseURL, request }) => {
  await page.route('**/*', (route) => [baseURL, apiOrigin].includes(new URL(route.request().url()).origin)
    ? route.continue() : route.abort());
  const orderListCalls = [];
  page.on('request', (req) => { if (req.url().startsWith(`${apiOrigin}/api/orders?`)) orderListCalls.push(Date.now()); });

  await page.goto('/');
  await page.getByLabel('Usuario', { exact: true }).fill('A70000003');
  await page.getByLabel('Contraseña', { exact: true }).fill('Admin-test-2026!');
  await page.getByRole('button', { name: 'Ingresar', exact: true }).click();
  await page.getByRole('button', { name: 'Optimización', exact: true }).click();

  // Canal en vivo: indicador visible y sin botón de actualización manual.
  await expect(page.getByText('Actualización en tiempo real')).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole('button', { name: 'Actualizar resultado' })).toHaveCount(0);

  // Sin cambios no hay consultas periódicas de pedidos (antes: una cada 15 s).
  const quietStart = orderListCalls.length;
  await page.waitForTimeout(20000);
  expect(orderListCalls.length - quietStart).toBe(0);

  // Un operario registra un pedido desde otra sesión.
  const token = await apiLogin(request, 'O70000001', 'Orders-test-2026!');
  const clients = await (await request.get(`${apiOrigin}/api/clients`, { headers: { Authorization: `Bearer ${token}` } })).json();
  const client = clients.find((item) => item.estado) ?? clients[0];
  const created = await request.post(`${apiOrigin}/api/orders`, {
    headers: { Authorization: `Bearer ${token}` },
    data: { id_cliente: client.id_cliente, piezas: [{ tipo_forma: 'RECTANGULO', id_tipo_vidrio: 7, espesor_mm: 6, cantidad: 2, width_mm: 300, height_mm: 200 }] },
  });
  expect(created.status()).toBe(201);
  const { id_pedido: orderId } = await created.json();

  await expect(page.getByRole('checkbox', { name: new RegExp(`Pedido #${orderId}\\b`) })).toBeVisible({ timeout: 10000 });
  await expect(page.getByRole('button', { name: 'Actualizar resultado' })).toHaveCount(0);
});
