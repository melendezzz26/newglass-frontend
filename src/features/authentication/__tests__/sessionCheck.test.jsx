import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../../App';

const stored = {
  access_token: 'token', token_type: 'bearer',
  usuario: { id_usuario: 1, username: 'A12345678', nombre: 'Ana', rol: 'Administrador', permisos: [] },
};

function json(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

describe('Comprobación de sesión con el backend caído', () => {
  beforeEach(() => { sessionStorage.setItem('optimizador.auth', JSON.stringify(stored)); });
  afterEach(() => { sessionStorage.clear(); vi.unstubAllGlobals(); });

  it('conserva la sesión y ofrece reintentar si el servidor no responde', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    render(<App />);
    expect(await screen.findByText('No se pudo comprobar tu sesión')).toBeInTheDocument();
    expect(screen.getByText(/No se pudo conectar con el servidor/)).toBeInTheDocument();
    expect(sessionStorage.getItem('optimizador.auth')).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'Ingresar' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
  });

  it('con un 503 también ofrece reintentar en lugar del inicio de sesión', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ detail: 'upstream' }, 503)));
    render(<App />);
    expect(await screen.findByText('No se pudo comprobar tu sesión')).toBeInTheDocument();
    expect(screen.queryByText('upstream')).toBeNull();
  });

  it('un 401 borra la sesión y lleva al inicio de sesión', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ detail: 'Token expirado.' }, 401)));
    render(<App />);
    expect(await screen.findByRole('button', { name: 'Ingresar' })).toBeInTheDocument();
    expect(sessionStorage.getItem('optimizador.auth')).toBeNull();
  });

  it('«Iniciar sesión de nuevo» descarta la sesión guardada', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Iniciar sesión de nuevo' }));
    expect(await screen.findByRole('button', { name: 'Ingresar' })).toBeInTheDocument();
    expect(sessionStorage.getItem('optimizador.auth')).toBeNull();
  });
});
