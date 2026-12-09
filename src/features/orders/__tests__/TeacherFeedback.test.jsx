import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import FormularioPedido from '../FormularioPedido';

vi.mock('@formkit/auto-animate/react', () => ({ useAutoAnimate: () => [null] }));

const catalog = [{ id_tipo_vidrio: 7, nombre: 'Templado', estado: true, espesores_mm: [6] }];
const response = (data, status = 200) => ({ ok: status < 400, status, json: async () => data });

async function selectClientAndGlass() {
  fetch.mockResolvedValueOnce(response([{ id_cliente: 41, nombre_razon_social: 'Cliente prueba', estado: true }]));
  fireEvent.change(screen.getByLabelText('Nombre del cliente'), { target: { value: 'prueba' } });
  fireEvent.click(screen.getByRole('button', { name: 'Buscar', exact: true }));
  fireEvent.click(await screen.findByRole('button', { name: 'Seleccionar Cliente prueba' }));
  fireEvent.change(screen.getByLabelText('Tipo de vidrio'), { target: { value: '7' } });
  fireEvent.change(screen.getByLabelText('Espesor del vidrio (mm)'), { target: { value: '6' } });
  fireEvent.change(screen.getByLabelText('Ancho (mm)'), { target: { value: '22' } });
  fireEvent.change(screen.getByLabelText('Alto (mm)'), { target: { value: '15' } });
}

describe('Observaciones docentes en el formulario de pedido', () => {
  beforeEach(() => { vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(catalog))); });
  afterEach(() => vi.unstubAllGlobals());

  it('no deja escribir millones de piezas y explica el límite de 500', async () => {
    render(<FormularioPedido token="t" standalone />);
    await screen.findByText('Falta seleccionar cliente');
    await selectClientAndGlass();
    const quantity = screen.getByLabelText('Cantidad');
    fireEvent.change(quantity, { target: { value: '250000000000000000000000' } });
    expect(quantity).toHaveValue(2500);
    expect(screen.getByText('La cantidad máxima por pieza es 500. Ingresa un número entero de 1 a 500.')).toBeVisible();
    expect(screen.getByRole('button', { name: /Guardar pedido/ })).toBeDisabled();
    expect(screen.queryByText(/e\+\d+ piezas/)).toBeNull();

    fireEvent.change(quantity, { target: { value: '500' } });
    expect(screen.queryByText(/La cantidad máxima por pieza/)).toBeNull();
    expect(screen.getByRole('button', { name: /Guardar pedido/ })).toBeEnabled();
  });

  it('Cancelar pedido está en el pie del pedido, separado de Guardar', async () => {
    render(<FormularioPedido token="t" standalone />);
    await screen.findByText('Falta seleccionar cliente');
    const footer = screen.getByRole('contentinfo', { name: 'Acciones del pedido' });
    const cancel = within(footer).getByRole('button', { name: /Cancelar pedido/ });
    // Sin cliente ni piezas no hay nada que cancelar.
    expect(cancel).toBeDisabled();
    await selectClientAndGlass();
    expect(cancel).toBeEnabled();
    expect(cancel.closest('.orders-form-footer__start')).not.toBeNull();
    expect(within(footer).getByRole('button', { name: /Guardar pedido/ }).closest('.orders-form-footer__end')).not.toBeNull();
    expect(footer).toHaveTextContent('Cliente prueba · 1 de 500 piezas');
  });
});

describe('Límite del optimizador por pieza (4000 mm, igual que el backend)', () => {
  beforeEach(() => { vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(catalog))); });
  afterEach(() => vi.unstubAllGlobals());

  it('bloquea un ancho mayor que 4000 mm con el mensaje del backend', async () => {
    render(<FormularioPedido token="t" standalone />);
    await screen.findByText('Falta seleccionar cliente');
    await selectClientAndGlass();
    const width = screen.getByLabelText('Ancho (mm)');
    fireEvent.change(width, { target: { value: '4000.5' } });
    fireEvent.blur(width);
    expect(screen.getByText('Cada medida de la pieza debe ser como máximo 4000 mm (ancho, alto o diámetro).')).toBeVisible();
    expect(screen.getByRole('button', { name: /Guardar pedido/ })).toBeDisabled();
    fireEvent.change(width, { target: { value: '4000' } });
    expect(screen.queryByText(/como máximo 4000 mm/)).toBeNull();
    expect(screen.getByRole('button', { name: /Guardar pedido/ })).toBeEnabled();
  });
});
