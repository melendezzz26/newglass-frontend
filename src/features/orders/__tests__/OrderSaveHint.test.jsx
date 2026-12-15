import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import FormularioPedido from '../FormularioPedido';

vi.mock('@formkit/auto-animate/react', () => ({ useAutoAnimate: () => [null] }));

const catalog = [{ id_tipo_vidrio: 7, nombre: 'Templado', estado: true, espesores_mm: [6] }];
const response = (data, status = 200) => ({ ok: status < 400, status, json: async () => data });

beforeEach(() => { vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(catalog))); });
afterEach(() => vi.unstubAllGlobals());

it('explica qué falta mientras Guardar pedido está deshabilitado', async () => {
  render(<FormularioPedido token="t" standalone />);
  await screen.findByText('Falta seleccionar cliente');
  fetch.mockResolvedValueOnce(response([{ id_cliente: 41, nombre_razon_social: 'Cliente prueba', estado: true }]));
  fireEvent.change(screen.getByLabelText('Nombre del cliente'), { target: { value: 'prueba' } });
  fireEvent.click(screen.getByRole('button', { name: 'Buscar', exact: true }));
  fireEvent.click(await screen.findByRole('button', { name: 'Seleccionar Cliente prueba' }));

  const save = screen.getByRole('button', { name: /Guardar pedido/ });
  expect(save).toBeDisabled();
  expect(save).toHaveAccessibleDescription('Selecciona el tipo de vidrio y el espesor.');

  fireEvent.change(screen.getByLabelText('Tipo de vidrio'), { target: { value: '7' } });
  fireEvent.change(screen.getByLabelText('Espesor del vidrio (mm)'), { target: { value: '6' } });
  expect(save).toHaveAccessibleDescription('Completa las medidas y la cantidad de Pieza 1.');

  fireEvent.change(screen.getByLabelText('Ancho (mm)'), { target: { value: '22' } });
  fireEvent.change(screen.getByLabelText('Alto (mm)'), { target: { value: '15' } });
  expect(save).toBeEnabled();
  expect(screen.queryByText(/Completa las medidas/)).toBeNull();
});
