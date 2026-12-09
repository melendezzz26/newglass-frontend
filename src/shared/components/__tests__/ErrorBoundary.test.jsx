import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ConnectionNotice, ErrorBoundary } from '../feedback';

function Bomb({ explode }) {
  if (explode.current) throw new Error('RunContractError: clave inesperada');
  return <p>Contenido</p>;
}

describe('ErrorBoundary (F13)', () => {
  it('muestra un aviso sin detalle técnico y permite reintentar', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const explode = { current: true };
    render(<ErrorBoundary><Bomb explode={explode} /></ErrorBoundary>);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Esta sección no se pudo mostrar');
    expect(alert).not.toHaveTextContent('RunContractError');
    explode.current = false;
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(screen.getByText('Contenido')).toBeInTheDocument();
  });

  it('vuelve al inicio y se reinicia al cambiar de vista', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const explode = { current: true };
    const onHome = vi.fn();
    const { rerender } = render(<ErrorBoundary resetKey="a" onHome={onHome}><Bomb explode={explode} /></ErrorBoundary>);
    fireEvent.click(screen.getByRole('button', { name: 'Volver al inicio' }));
    expect(onHome).toHaveBeenCalled();
    explode.current = false;
    rerender(<ErrorBoundary resetKey="b" onHome={onHome}><Bomb explode={explode} /></ErrorBoundary>);
    expect(screen.getByText('Contenido')).toBeInTheDocument();
  });
});

describe('ConnectionNotice', () => {
  it('aparece al perder la conexión y desaparece al recuperarla', () => {
    render(<ConnectionNotice />);
    expect(screen.queryByRole('alert')).toBeNull();
    act(() => { window.dispatchEvent(new Event('offline')); });
    expect(screen.getByRole('alert')).toHaveTextContent('Sin conexión a internet');
    act(() => { window.dispatchEvent(new Event('online')); });
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
