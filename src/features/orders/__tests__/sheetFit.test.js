import { describe, expect, it } from 'vitest';
import { groupStockWarning, sheetFitWarning } from '../sheetFit';

const sheets = [
  { id_plancha: 1, id_tipo_vidrio: 1, espesor_mm: '6.0', ancho_mm: '2440.00', alto_mm: '1830.00', cantidad: 3, estado: true },
  { id_plancha: 2, id_tipo_vidrio: 1, espesor_mm: '6.0', ancho_mm: '3300.00', alto_mm: '2140.00', cantidad: 0, estado: true },
  { id_plancha: 3, id_tipo_vidrio: 2, espesor_mm: '6.0', ancho_mm: '5000.00', alto_mm: '5000.00', cantidad: 1, estado: true },
];
const rect = (width_mm, height_mm) => ({ tipo_forma: 'RECTANGULO', dimensiones: { width_mm, height_mm } });

describe('sheetFitWarning', () => {
  it('no avisa si la pieza cabe, también girada', () => {
    expect(sheetFitWarning(rect('2000', '1500'), sheets, '1', '6')).toBeNull();
    expect(sheetFitWarning(rect('1800', '2400'), sheets, '1', '6')).toBeNull();
  });

  it('avisa si la pieza supera todas las planchas con stock de su vidrio y espesor', () => {
    const warning = sheetFitWarning(rect('3000', '2000'), sheets, '1', '6');
    expect(warning).toMatch(/más grande que todas las planchas/);
    expect(warning).toContain('2440 × 1830 mm');
  });

  it('una circunferencia usa su diámetro', () => {
    expect(sheetFitWarning({ tipo_forma: 'CIRCUNFERENCIA', dimensiones: { radius_mm: '1000' } }, sheets, '1', '6')).toMatch(/más grande/);
  });

  it('un polígono recibe un aviso matizado', () => {
    const polygon = { tipo_forma: 'POLIGONO_CONVEXO', dimensiones: { vertices: [[0, 0], [3000, 0], [0, 2000]] } };
    expect(sheetFitWarning(polygon, sheets, '1', '6')).toMatch(/podría no caber/);
  });

  it('sin inventario consultado o sin medidas no avisa', () => {
    expect(sheetFitWarning(rect('9000', '9000'), null, '1', '6')).toBeNull();
    expect(sheetFitWarning(rect('', ''), sheets, '1', '6')).toBeNull();
  });
});

describe('groupStockWarning', () => {
  it('avisa cuando no hay stock del vidrio y espesor', () => {
    expect(groupStockWarning(sheets, '1', '8')).toMatch(/No hay planchas con stock/);
    expect(groupStockWarning(sheets, '1', '6')).toBeNull();
    expect(groupStockWarning(null, '1', '6')).toBeNull();
  });
});
