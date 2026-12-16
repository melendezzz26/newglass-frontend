import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { CalculationPreview } from '../CalculationPreview';
import { previewAngles, previewOrder, STAGE_MS, TURN_MS } from '../calculationPreviewModel';

const rect = (id, width, height, extra = {}) => ({ id_pedido: 1, id_pieza: id, cantidad: 1,
  geometria: { type: 'RECTANGULO', width_mm: width, height_mm: height }, ...extra });

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test('orders pieces by larger area, then longer side, then order and piece', () => {
  const pieces = [rect(1, 10, 10), rect(2, 20, 5), rect(3, 30, 30), rect(4, 25, 4),
    { id_pedido: 1, id_pieza: 5, cantidad: 1, geometria: { type: 'CIRCUNFERENCIA', radius_mm: 1 } }];
  expect(previewOrder(pieces).map(p => p.id_pieza)).toEqual([3, 4, 2, 1, 5]);
});

test('turns in the configured angular step and falls back to 5 degrees', () => {
  expect(previewAngles('5')).toHaveLength(72);
  expect(previewAngles('5').slice(0, 3)).toEqual([0, 5, 10]);
  expect(previewAngles('90')).toEqual([0, 90, 180, 270]);
  expect(previewAngles('0')).toEqual(previewAngles(5));
  expect(previewAngles('1')).toHaveLength(72);
});

test('walks through review, order and turning stages and labels itself as illustrative', () => {
  render(<CalculationPreview pieces={[rect(7, 40, 20), rect(8, 10, 10)]} step="5" method="Primer ajuste" />);
  expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('Revisión de piezas');
  expect(screen.getByText('Revisando 2 piezas del pedido.')).toBeVisible();
  act(() => vi.advanceTimersByTime(Math.ceil(STAGE_MS / TURN_MS) * TURN_MS));
  expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('Orden de piezas');
  expect(screen.getByText('Pedido #1 · Pieza #7')).toBeVisible();
  act(() => vi.advanceTimersByTime((Math.ceil(STAGE_MS / TURN_MS) + 3) * TURN_MS));
  expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('Giros y colocación');
  expect(screen.getByRole('img', { name: /Pieza #7 girada \d+ grados/ })).toBeInTheDocument();
  expect(screen.getByText(/paso de 5°/)).toBeVisible();
  expect(screen.getByText(/Vista ilustrativa mientras el servidor calcula/)).toBeVisible();
});

test('renders nothing without drawable pieces', () => {
  const { container } = render(<CalculationPreview pieces={[]} step="5" method="FF" />);
  expect(container).toBeEmptyDOMElement();
});
