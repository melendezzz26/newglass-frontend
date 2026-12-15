import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import OrderClientSelector from '../OrderClientSelector';
import { clearLookupCache } from '../../clients/clientsApi';

const client = { id_cliente: 41, nombre_razon_social: 'Vidrios Norte', tipo_documento: 'DNI', numero_documento: '71234567', estado: false };
const response = (data, status = 200) => ({ ok: status < 400, status, json: async () => data });
function Harness() {
  const [selected, setSelected] = useState(null);
  return <OrderClientSelector value={selected} onChange={setSelected} token="test-token" />;
}
beforeEach(() => vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response([client]))));
afterEach(() => { vi.unstubAllGlobals(); clearLookupCache(); });

test('rechaza búsqueda alfabética sin enviar la solicitud', () => {
  render(<Harness />);
  fireEvent.change(screen.getByLabelText('Buscar por'), { target: { value: 'document' } });
  // Observación docente: las letras no llegan al campo y se explica por qué.
  fireEvent.change(screen.getByLabelText('Documento del cliente'), { target: { value: 'abcdefgh' } });
  expect(screen.getByLabelText('Documento del cliente')).toHaveValue('');
  expect(screen.getByText('El DNI o RUC solo admite números.')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Buscar', exact: true })).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Documento del cliente'), { target: { value: '7123a' } });
  expect(screen.getByLabelText('Documento del cliente')).toHaveValue('7123');
  fireEvent.click(screen.getByRole('button', { name: 'Buscar', exact: true }));
  expect(screen.getByText('Ingresa un DNI de 8 dígitos o un RUC de 11 dígitos.')).toBeVisible();
  expect(fetch).not.toHaveBeenCalled();
});

test('al cambiar a DNI o RUC se descartan las letras ya escritas', () => {
  render(<Harness />);
  fireEvent.change(screen.getByLabelText('Nombre del cliente'), { target: { value: 'Ana 123' } });
  fireEvent.change(screen.getByLabelText('Buscar por'), { target: { value: 'document' } });
  expect(screen.getByLabelText('Documento del cliente')).toHaveValue('123');
});

test('número de documento y teléfono del alta solo admiten números', () => {
  render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: 'Registrar nuevo cliente' }));
  fireEvent.change(screen.getByLabelText('Tipo de documento'), { target: { value: 'DNI' } });
  fireEvent.change(screen.getByLabelText('Número de documento'), { target: { value: 'bfbdfbdfb' } });
  expect(screen.getByLabelText('Número de documento')).toHaveValue('');
  expect(screen.getByText('El número de documento solo admite números.')).toBeVisible();
  fireEvent.change(screen.getByLabelText('Teléfono / celular'), { target: { value: '98x765' } });
  expect(screen.getByLabelText('Teléfono / celular')).toHaveValue('98765');
  expect(screen.getByText('El teléfono solo admite números.')).toBeVisible();
});

test('valida documento y teléfono cerca de cada campo', () => {
  render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: 'Registrar nuevo cliente' }));
  fireEvent.change(screen.getByLabelText('Nombre o razón social'), { target: { value: 'Cliente' } });
  fireEvent.change(screen.getByLabelText('Tipo de documento'), { target: { value: 'DNI' } });
  fireEvent.change(screen.getByLabelText('Número de documento'), { target: { value: 'ABCDEFGH' } });
  fireEvent.change(screen.getByLabelText('Teléfono / celular'), { target: { value: '123' } });
  fireEvent.click(screen.getByRole('button', { name: 'Registrar y seleccionar' }));
  expect(screen.getByText('El DNI debe contener exactamente 8 dígitos.')).toBeVisible();
  expect(screen.getByText('El celular debe contener exactamente 9 dígitos.')).toBeVisible();
  expect(fetch).not.toHaveBeenCalled();
});

test.each(['query', 'document'])('busca explícitamente por %s y selecciona por teclado', async (mode) => {
  const user = userEvent.setup();
  render(<Harness />);
  expect(screen.getByText(/Buscar por nombre, DNI o RUC/)).toBeVisible();
  expect(screen.getByRole('option', { name: 'DNI o RUC' })).toBeInTheDocument();
  expect(screen.queryByText('Documento exacto')).not.toBeInTheDocument();
  expect(fetch).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Buscar', exact: true })).toBeDisabled();
  await user.selectOptions(screen.getByLabelText('Buscar por'), mode);
  const input = screen.getByLabelText(mode === 'query' ? 'Nombre del cliente' : 'Documento del cliente');
  await user.type(input, mode === 'query' ? 'Norte' : '71234567');
  expect(fetch).not.toHaveBeenCalled();
  await user.keyboard('{Enter}');
  const select = await screen.findByRole('button', { name: 'Seleccionar Vidrios Norte' });
  expect(fetch.mock.calls[0][0]).toContain(mode === 'query' ? '?query=Norte' : '?document=71234567');
  expect(fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer test-token');
  expect(screen.getByText('DNI — 71234567 · Inactivo')).toBeVisible();
  select.focus();
  await user.keyboard('{Enter}');
  expect(screen.getByLabelText('Cliente seleccionado')).toHaveTextContent('Vidrios Norte');
  expect(screen.getByLabelText('Cliente seleccionado')).toHaveFocus();
  await user.click(screen.getByRole('button', { name: 'Cambiar cliente' }));
  expect(await screen.findByLabelText(mode === 'query' ? 'Nombre del cliente' : 'Documento del cliente')).toBeVisible();
});

test('muestra carga, vacío, fallo controlado y permite reintentar', async () => {
  render(<Harness />);
  fireEvent.change(screen.getByLabelText('Nombre del cliente'), { target: { value: 'Norte' } });
  let resolve;
  fetch.mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
  fireEvent.click(screen.getByRole('button', { name: 'Buscar', exact: true }));
  expect(screen.getByText('Buscando clientes…')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Buscar', exact: true })).toBeDisabled();
  await act(async () => resolve(response([])));
  expect(screen.getByText('No se encontraron clientes')).toBeVisible();
  fetch.mockRejectedValueOnce(new Error('private network failure'));
  fireEvent.click(screen.getByRole('button', { name: 'Buscar', exact: true }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Revisa tu conexión');
  expect(screen.getByRole('alert')).not.toHaveTextContent('private');
  fireEvent.click(screen.getByRole('button', { name: 'Buscar', exact: true }));
  expect(await screen.findByText('Vidrios Norte')).toBeVisible();
});

test('registra con campos opcionales y selecciona automáticamente; doble envío bloqueado', async () => {
  render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: 'Registrar nuevo cliente' }));
  expect(screen.getByLabelText('Nombre o razón social')).toHaveFocus();
  // Sin nombre, el botón explica qué falta en lugar de quedar deshabilitado sin aviso.
  fireEvent.click(screen.getByRole('button', { name: 'Registrar y seleccionar' }));
  expect(screen.getByText('Ingresa el nombre o la razón social.')).toBeVisible();
  expect(fetch).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Nombre o razón social'), { target: { value: ' Vidrios Norte ' } });
  fireEvent.change(screen.getByLabelText('Tipo de documento'), { target: { value: 'DNI' } });
  // El DNI completo dispara la consulta a RENIEC; el nombre escrito a mano no se pisa.
  fetch.mockResolvedValueOnce(response({ nombre_razon_social: 'OTRO NOMBRE' }));
  fireEvent.change(screen.getByLabelText('Número de documento'), { target: { value: '71234567' } });
  expect(await screen.findByText(/Datos de RENIEC/)).toBeVisible();
  expect(screen.getByLabelText('Nombre o razón social')).toHaveValue(' Vidrios Norte ');
  let resolve;
  fetch.mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
  fireEvent.click(screen.getByRole('button', { name: 'Registrar y seleccionar' }));
  fireEvent.click(screen.getByRole('button', { name: 'Registrando cliente…' }));
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(screen.getByLabelText('Nombre o razón social')).toBeDisabled();
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ nombre_razon_social: 'Vidrios Norte', tipo_documento: 'DNI', numero_documento: '71234567', telefono: null });
  await act(async () => resolve(response(client, 201)));
  expect(screen.getByText('Cliente registrado y seleccionado para este pedido.')).toBeVisible();
  expect(screen.getByLabelText('Cliente seleccionado')).toHaveTextContent('Vidrios Norte');
});

test.each([409, 422, 500])('alta %s conserva datos y oculta detalles técnicos', async (status) => {
  render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: 'Registrar nuevo cliente' }));
  fireEvent.change(screen.getByLabelText('Nombre o razón social'), { target: { value: 'Vidrios Norte' } });
  fireEvent.change(screen.getByLabelText('Tipo de documento'), { target: { value: 'DNI' } });
  fireEvent.change(screen.getByLabelText('Número de documento'), { target: { value: '71234567' } });
  fetch.mockResolvedValueOnce(response({ detail: [{ msg: 'private SQL' }] }, status));
  fireEvent.click(screen.getByRole('button', { name: 'Registrar y seleccionar' }));
  const alert = await screen.findByRole('alert');
  expect(alert).not.toHaveTextContent('private SQL');
  expect(alert).toHaveTextContent(status === 409 ? 'Ya existe un cliente' : status === 422 ? 'Revisa los datos' : 'Inténtalo otra vez');
  expect(screen.getByLabelText('Nombre o razón social')).toHaveValue('Vidrios Norte');
  expect(screen.getByRole('button', { name: 'Registrar y seleccionar' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Volver a buscar' }));
  expect(screen.getByLabelText('Nombre del cliente')).toBeVisible();
});

test('aborta la consulta al desmontar el formulario', async () => {
  fetch.mockImplementationOnce(() => new Promise(() => {}));
  const { unmount } = render(<Harness />);
  fireEvent.change(screen.getByLabelText('Nombre del cliente'), { target: { value: 'Norte' } });
  fireEvent.click(screen.getByRole('button', { name: 'Buscar', exact: true }));
  const { signal } = fetch.mock.calls[0][1];
  unmount();
  expect(signal.aborted).toBe(true);
});

test('documento repetido ofrece buscar al cliente existente y lo muestra', async () => {
  render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: 'Registrar nuevo cliente' }));
  fireEvent.change(screen.getByLabelText('Nombre o razón social'), { target: { value: 'Otro nombre' } });
  fireEvent.change(screen.getByLabelText('Tipo de documento'), { target: { value: 'DNI' } });
  fireEvent.change(screen.getByLabelText('Número de documento'), { target: { value: '71234567' } });
  fetch.mockResolvedValueOnce(response({ detail: 'duplicado' }, 409));
  fireEvent.click(screen.getByRole('button', { name: 'Registrar y seleccionar' }));
  const action = await screen.findByRole('button', { name: 'Buscar el cliente con el documento 71234567' });
  fetch.mockResolvedValueOnce(response([client]));
  fireEvent.click(action);
  expect(await screen.findByRole('button', { name: 'Seleccionar Vidrios Norte' })).toBeVisible();
  expect(screen.getByLabelText('Documento del cliente')).toHaveValue('71234567');
  expect(String(fetch.mock.calls.at(-1)[0])).toContain('71234567');
});

test('al corregir el formulario desaparece el error anterior del servidor', async () => {
  render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: 'Registrar nuevo cliente' }));
  fireEvent.change(screen.getByLabelText('Nombre o razón social'), { target: { value: 'Otro nombre' } });
  fireEvent.change(screen.getByLabelText('Tipo de documento'), { target: { value: 'DNI' } });
  fireEvent.change(screen.getByLabelText('Número de documento'), { target: { value: '71234567' } });
  fetch.mockResolvedValueOnce(response({ detail: 'duplicado' }, 409));
  fireEvent.click(screen.getByRole('button', { name: 'Registrar y seleccionar' }));
  await screen.findByText(/Ya existe un cliente/);
  fireEvent.change(screen.getByLabelText('Número de documento'), { target: { value: '71234568' } });
  expect(screen.queryByText(/Ya existe un cliente/)).not.toBeInTheDocument();
});

test('RUC con dígito verificador incorrecto y celular que no empieza con 9 se rechazan', () => {
  render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: 'Registrar nuevo cliente' }));
  fireEvent.change(screen.getByLabelText('Nombre o razón social'), { target: { value: 'Empresa' } });
  fireEvent.change(screen.getByLabelText('Tipo de documento'), { target: { value: 'RUC' } });
  fireEvent.change(screen.getByLabelText('Número de documento'), { target: { value: '20123456789' } });
  fireEvent.change(screen.getByLabelText('Teléfono / celular'), { target: { value: '812345678' } });
  fireEvent.click(screen.getByRole('button', { name: 'Registrar y seleccionar' }));
  expect(screen.getByText(/dígito verificador de SUNAT/)).toBeVisible();
  expect(screen.getByText('El celular debe empezar con 9.')).toBeVisible();
  expect(fetch).not.toHaveBeenCalled();
});

test('al completar el RUC rellena nombre y dirección de SUNAT; sin token avisa y deja escribir', async () => {
  fetch.mockResolvedValueOnce(response({ nombre_razon_social: 'EMPRESA PRUEBA SAC', estado: 'ACTIVO', condicion: 'HABIDO',
    direccion: 'AV. PRUEBA 123 - LIMA' }));
  render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: 'Registrar nuevo cliente' }));
  fireEvent.change(screen.getByLabelText('Tipo de documento'), { target: { value: 'RUC' } });
  fireEvent.change(screen.getByLabelText('Número de documento'), { target: { value: '2000000000' } });
  expect(fetch).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Número de documento'), { target: { value: '20000000001' } });
  expect(await screen.findByDisplayValue('EMPRESA PRUEBA SAC')).toBeVisible();
  expect(fetch.mock.calls[0][0]).toContain('/api/clients/lookup?tipo_documento=RUC&numero_documento=20000000001');
  expect(screen.getByText(/ACTIVO \/ HABIDO/)).toBeVisible();
  expect(screen.getByText(/Dirección fiscal: AV\. PRUEBA 123 - LIMA/)).toBeVisible();
  fireEvent.change(screen.getByLabelText('Tipo de documento'), { target: { value: 'DNI' } });
  fetch.mockResolvedValueOnce(response({ detail: 'x' }, 503));
  fireEvent.change(screen.getByLabelText('Número de documento'), { target: { value: '71234567' } });
  expect(await screen.findByText(/todavía no está activada/)).toBeVisible();
  expect(screen.getByLabelText('Nombre o razón social')).toBeEnabled();
});

test('avisa si SUNAT indica que el RUC está de baja o no habido, y no repite la consulta', async () => {
  fetch.mockResolvedValueOnce(response({ nombre_razon_social: 'EMPRESA BAJA SAC', estado: 'BAJA DE OFICIO', condicion: 'NO HABIDO',
    direccion: null }));
  render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: 'Registrar nuevo cliente' }));
  fireEvent.change(screen.getByLabelText('Tipo de documento'), { target: { value: 'RUC' } });
  fireEvent.change(screen.getByLabelText('Número de documento'), { target: { value: '20000000001' } });
  expect(await screen.findByText(/está BAJA DE OFICIO y NO HABIDO/)).toBeVisible();
  fireEvent.change(screen.getByLabelText('Número de documento'), { target: { value: '2000000000' } });
  fireEvent.change(screen.getByLabelText('Número de documento'), { target: { value: '20000000001' } });
  expect(await screen.findByDisplayValue('EMPRESA BAJA SAC')).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('un RUC con dígito verificador incorrecto no se consulta', () => {
  render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: 'Registrar nuevo cliente' }));
  fireEvent.change(screen.getByLabelText('Tipo de documento'), { target: { value: 'RUC' } });
  fireEvent.change(screen.getByLabelText('Número de documento'), { target: { value: '20123456789' } });
  expect(screen.getByText(/dígito verificador de SUNAT/)).toBeVisible();
  expect(fetch).not.toHaveBeenCalled();
});

test('edita nombre y celular del cliente seleccionado sin tocar el documento', async () => {
  render(<Harness />);
  fireEvent.change(screen.getByLabelText('Nombre del cliente'), { target: { value: 'Vidrios' } });
  fireEvent.click(screen.getByRole('button', { name: 'Buscar', exact: true }));
  fireEvent.click(await screen.findByRole('button', { name: 'Seleccionar Vidrios Norte' }));
  fireEvent.click(screen.getByRole('button', { name: 'Editar datos' }));
  expect(screen.queryByLabelText('Número de documento')).toBeNull();
  fireEvent.change(screen.getByLabelText('Nombre o razón social'), { target: { value: 'Vidrios Norte SAC' } });
  fireEvent.change(screen.getByLabelText('Teléfono / celular'), { target: { value: '912345678' } });
  fetch.mockResolvedValueOnce(response({ ...client, nombre_razon_social: 'Vidrios Norte SAC', telefono: '912345678' }));
  fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
  expect(await screen.findByText('Datos del cliente actualizados.')).toBeVisible();
  const [url, init] = fetch.mock.calls.at(-1);
  expect(url).toMatch(/\/api\/clients\/41$/);
  expect(init.method).toBe('PATCH');
  expect(JSON.parse(init.body)).toEqual({ nombre_razon_social: 'Vidrios Norte SAC', telefono: '912345678' });
  expect(screen.getByText('Vidrios Norte SAC')).toBeVisible();
  expect(screen.getByText(/Cel\. 912345678/)).toBeVisible();
});

test('al corregir un dígito del DNI se borra el nombre traído y se pone el del nuevo número', async () => {
  fetch.mockResolvedValueOnce(response({ nombre_razon_social: 'PERSONA EQUIVOCADA' }));
  render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: 'Registrar nuevo cliente' }));
  fireEvent.change(screen.getByLabelText('Tipo de documento'), { target: { value: 'DNI' } });
  fireEvent.change(screen.getByLabelText('Número de documento'), { target: { value: '71234560' } });
  expect(await screen.findByDisplayValue('PERSONA EQUIVOCADA')).toBeVisible();
  fireEvent.change(screen.getByLabelText('Número de documento'), { target: { value: '7123456' } });
  expect(screen.getByLabelText('Nombre o razón social')).toHaveValue('');
  fetch.mockResolvedValueOnce(response({ nombre_razon_social: 'PERSONA CORRECTA' }));
  fireEvent.change(screen.getByLabelText('Número de documento'), { target: { value: '71234567' } });
  expect(await screen.findByDisplayValue('PERSONA CORRECTA')).toBeVisible();
  // Reemplazar un dígito sin borrar (número completo a otro completo) también actualiza.
  fetch.mockResolvedValueOnce(response({ detail: 'x' }, 404));
  fireEvent.change(screen.getByLabelText('Número de documento'), { target: { value: '71234568' } });
  expect(screen.getByLabelText('Nombre o razón social')).toHaveValue('');
  expect(await screen.findByText(/No se encontró ese DNI/)).toBeVisible();
});
