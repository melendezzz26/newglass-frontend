import { describe, expect, it } from 'vitest';
import { MAX_DB_INTEGER, dimensionError, integerQuantityError } from '../numericLimits';

describe('dimensionError (límites NUMERIC de la base)', () => {
  it.each(['1', '2440', '0.5', '1234.56', '99999999.99'])('acepta %s', (value) => {
    expect(dimensionError(value)).toBeNull();
  });

  it('pide completar un campo vacío', () => {
    expect(dimensionError('  ', 'el ancho')).toBe('Completa el ancho.');
  });

  it.each(['0', '-3', 'abc', 'Infinity'])('rechaza %s como no positivo', (value) => {
    expect(dimensionError(value)).toBe('Ingresa un número mayor que cero.');
  });

  it('rechaza valores que la columna no puede guardar', () => {
    expect(dimensionError('100000000')).toMatch(/no puede superar/);
    expect(dimensionError('1e12')).toMatch(/no puede superar/);
  });

  it('rechaza más de 2 decimales, también en notación científica', () => {
    expect(dimensionError('10.123')).toBe('Usa como máximo 2 decimales.');
    expect(dimensionError('1e-3')).toBe('Usa como máximo 2 decimales.');
    expect(dimensionError('1.5e1')).toBeNull();
  });
});

describe('integerQuantityError (INTEGER de la base)', () => {
  it('acepta enteros en rango', () => {
    expect(integerQuantityError('3')).toBeNull();
    expect(integerQuantityError('0', { min: 0 })).toBeNull();
    expect(integerQuantityError(String(MAX_DB_INTEGER))).toBeNull();
  });

  it('rechaza decimales, cero y negativos', () => {
    expect(integerQuantityError('2.5')).toBe('Ingresa una cantidad entera mayor que cero.');
    expect(integerQuantityError('0')).toBe('Ingresa una cantidad entera mayor que cero.');
    expect(integerQuantityError('-1', { min: 0 })).toBe('Ingresa una cantidad entera mayor o igual que cero.');
  });

  it('rechaza cantidades que desbordan INTEGER', () => {
    expect(integerQuantityError(String(MAX_DB_INTEGER + 1))).toMatch(/no puede superar/);
  });
});
