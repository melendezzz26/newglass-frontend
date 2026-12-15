import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import BulkOrdersImport from '../BulkOrdersImport';

const json = (body, status = 200) => Promise.resolve(new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json' } }));

afterEach(() => vi.unstubAllGlobals());

test('muestra la vista previa y registra solo los pedidos listos', async () => {
  const fetchMock = vi.fn((url, options = {}) => {
    if (url.includes('/import/validate')) return json({ archivo: 'p.csv', resumen: {}, filas: [
      { fila: 2, texto: 'R,2,1200,800', estado: 'VALIDO', tipo_forma: 'RECTANGULO', cantidad: 2, medidas: { width_mm: 1200, height_mm: 800 }, causas: [] },
      { fila: 3, texto: 'R,1,100,100', estado: 'VALIDO', tipo_forma: 'RECTANGULO', cantidad: 1, medidas: { width_mm: 100, height_mm: 100 }, causas: [] },
    ] });
    if (url.includes('/api/clients')) return json([{ id_cliente: 3, numero_documento: '20000000001', nombre_razon_social: 'PRUEBA AUDITORIA' }]);
    if (url.includes('/tipos-vidrio')) return json([{ id_tipo_vidrio: 1, nombre: 'Incoloro', espesores_mm: ['6.0'], estado: true }]);
    if (url.endsWith('/api/orders') && options.method === 'POST') return json({ id_pedido: 40 }, 201);
    return json({}, 404);
  });
  vi.stubGlobal('fetch', fetchMock);
  const onDone = vi.fn();
  render(<BulkOrdersImport token="t" onClose={() => {}} onDone={onDone} />);
  const file = new File(['PEDIDO,DOCUMENTO_CLIENTE,TIPO_VIDRIO,ESPESOR,TIPO,CANTIDAD,MEDIDAS\n'
    + '1,20000000001,Incoloro,6,R,2,1200,800\n2,11111111,Incoloro,6,R,1,100,100\n'], 'p.csv', { type: 'text/csv' });
  fireEvent.change(screen.getByLabelText('Archivo CSV de pedidos'), { target: { files: [file] } });
  expect(await screen.findByText(/2 pedidos en el archivo: 1 listos y 1 con observaciones/)).toBeVisible();
  expect(screen.getByText(/no hay un cliente registrado con el documento 11111111/)).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: /Registrar 1 pedido/ }));
  expect(await screen.findByText('Registrado como #40')).toBeVisible();
  expect(onDone).toHaveBeenCalledWith([{ pedido: '1', id: 40 }]);
  const created = fetchMock.mock.calls.find(([url, options]) => url.endsWith('/api/orders') && options?.method === 'POST');
  expect(JSON.parse(created[1].body)).toEqual({ id_cliente: 3, piezas: [
    { id_tipo_vidrio: 1, espesor_mm: 6, tipo_forma: 'RECTANGULO', cantidad: 2, width_mm: 1200, height_mm: 800 }] });
});
