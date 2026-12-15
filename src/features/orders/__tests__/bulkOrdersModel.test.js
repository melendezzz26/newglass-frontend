import { expect, test } from 'vitest';
import { buildBulkOrders, parseBulkOrdersCsv } from '../bulkOrdersModel';

const clients = [{ id_cliente: 3, numero_documento: '20000000001', nombre_razon_social: 'PRUEBA AUDITORIA' },
  { id_cliente: 4, numero_documento: '45678901', nombre_razon_social: 'PRUEBA AUDITORIA 3' }];
const materials = [{ id_tipo_vidrio: 1, nombre: 'Incoloro', espesores_mm: ['6.0', '8.0'] }];

test('separa columnas con coma o punto y coma y deja la pieza tal cual', () => {
  const { rows, error } = parseBulkOrdersCsv([
    'PEDIDO,DOCUMENTO_CLIENTE,TIPO_VIDRIO,ESPESOR,TIPO,CANTIDAD,MEDIDAS',
    '1,20000000001,Incoloro,6,R,2,1200,800',
    '2;45678901;Incoloro;6,0;P;1;{{0;0};{600;0};{600;400};{0;400}}',
    '', 'solo,tres,columnas',
  ].join('\n'));
  expect(error).toBe('');
  expect(rows.map(row => [row.fila, row.pedido, row.espesor, row.pieza])).toEqual([
    [2, '1', '6', 'R,2,1200,800'], [3, '2', '6,0', 'P;1;{{0;0};{600;0};{600;400};{0;400}}'], [5, undefined, undefined, undefined]]);
  expect(rows[2].error).toMatch(/Faltan columnas/);
});

test('agrupa por pedido, resuelve cliente y material y explica cada observación', () => {
  const { rows } = parseBulkOrdersCsv([
    '1,20000000001,Incoloro,6,R,2,1200,800', '1,20000000001,incoloro,6,C,1,300',
    '2,99999999,Incoloro,6,R,1,100,100', '3,45678901,Bronce,6,R,1,100,100', '4,45678901,Incoloro,5,R,1,100,100',
  ].join('\n'));
  const validated = { filas: [
    { fila: 1, estado: 'VALIDO', tipo_forma: 'RECTANGULO', cantidad: 2, medidas: { width_mm: 1200, height_mm: 800 } },
    { fila: 2, estado: 'VALIDO', tipo_forma: 'CIRCUNFERENCIA', cantidad: 1, medidas: { radius_mm: 300 } },
    { fila: 3, estado: 'VALIDO', tipo_forma: 'RECTANGULO', cantidad: 1, medidas: { width_mm: 100, height_mm: 100 } },
    { fila: 4, estado: 'VALIDO', tipo_forma: 'RECTANGULO', cantidad: 1, medidas: { width_mm: 100, height_mm: 100 } },
    { fila: 5, estado: 'OBSERVADO', causas: ['Ancho inválido'] },
  ] };
  const orders = buildBulkOrders(rows, validated, clients, materials);
  expect(orders[0].body).toEqual({ id_cliente: 3, piezas: [
    { id_tipo_vidrio: 1, espesor_mm: 6, tipo_forma: 'RECTANGULO', cantidad: 2, width_mm: 1200, height_mm: 800 },
    { id_tipo_vidrio: 1, espesor_mm: 6, tipo_forma: 'CIRCUNFERENCIA', cantidad: 1, radius_mm: 300 }] });
  expect(orders[0].unidades).toBe(3);
  expect(orders[1].errores.join(' ')).toMatch(/no hay un cliente registrado con el documento 99999999/);
  expect(orders[2].errores.join(' ')).toMatch(/No existe el tipo de vidrio "Bronce"/);
  expect(orders[3].errores.join(' ')).toMatch(/Incoloro no está disponible en 5 mm/);
  expect(orders.slice(1).every(order => order.body === null)).toBe(true);
});

test('rechaza un archivo vacío o con más de 500 filas', () => {
  expect(parseBulkOrdersCsv('').error).toMatch(/vacío/);
  expect(parseBulkOrdersCsv(Array.from({ length: 501 }, () => '1,1,Incoloro,6,R,1,100,100').join('\n')).error).toMatch(/500 filas/);
});
