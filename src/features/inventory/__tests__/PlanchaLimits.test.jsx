import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import RegistrarPlanchaForm from '../RegistrarPlanchaForm';

const catalogo = [{ id_tipo_vidrio: 1, nombre: 'Float', estado: true, espesores_mm: [6] }];

function fill(values) {
  fireEvent.change(screen.getByLabelText('Tipo de vidrio *'), { target: { value: '1' } });
  fireEvent.change(screen.getByLabelText('Espesor (mm) *'), { target: { value: '6' } });
  for (const [label, value] of Object.entries(values)) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
}

describe('Registrar plancha: límites técnicos de la base', () => {
  it('no envía medidas que NUMERIC(10, 2) no puede guardar', () => {
    const onSubmit = vi.fn();
    render(<RegistrarPlanchaForm catalogo={catalogo} onSubmit={onSubmit} />);
    fill({ 'Ancho (mm) *': '1e12', 'Alto (mm) *': '1830.555', 'Cantidad *': '99999999999' });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar plancha' }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText(/no puede superar 99.999.999,99 mm|no puede superar 99,999,999.99 mm/)).toBeInTheDocument();
    expect(screen.getByText('Usa como máximo 2 decimales.')).toBeInTheDocument();
    expect(screen.getByText(/La cantidad no puede superar/)).toBeInTheDocument();
  });

  it('envía una plancha válida', () => {
    const onSubmit = vi.fn().mockResolvedValue();
    render(<RegistrarPlanchaForm catalogo={catalogo} onSubmit={onSubmit} />);
    fill({ 'Ancho (mm) *': '2440', 'Alto (mm) *': '1830.5', 'Cantidad *': '3' });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar plancha' }));
    expect(onSubmit).toHaveBeenCalledWith({ id_tipo_vidrio: 1, espesor_mm: 6, ancho_mm: 2440, alto_mm: 1830.5, cantidad: 3 });
  });
});
