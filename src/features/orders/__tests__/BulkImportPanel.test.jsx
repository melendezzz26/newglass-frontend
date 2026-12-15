// HU-018 T02: cargar el archivo, ver la vista previa y elegir el material sin registrar el pedido.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import FormularioPedido from '../FormularioPedido';

vi.mock('@formkit/auto-animate/react', () => ({ useAutoAnimate: () => [null] }));

const catalog = [
  { id_tipo_vidrio: 7, nombre: 'Templado', estado: true, espesores_mm: [5.5, 6] },
  { id_tipo_vidrio: 8, nombre: 'Laminado', estado: true, espesores_mm: [4] },
];
const PREVIEW = {
  archivo: 'piezas.csv',
  resumen: { total: 3, validas: 2, observadas: 1 },
  filas: [
    { fila: 2, texto: 'R,3,800,600', estado: 'VALIDO', tipo_forma: 'RECTANGULO', cantidad: 3, medidas: { width_mm: 800, height_mm: 600 }, causas: [] },
    { fila: 3, texto: 'P,1,{{300,},{400,},{500,}}', estado: 'VALIDO', tipo_forma: 'POLIGONO_CONVEXO', cantidad: 1, medidas: { vertices_mm: [[0, 0], [300, 0], [300, 400]] }, causas: [] },
    { fila: 4, texto: 'C,0,150', estado: 'OBSERVADO', tipo_forma: 'CIRCUNFERENCIA', cantidad: null, medidas: null, causas: ['Cantidad debe ser un entero mayor a 0'] },
  ],
};
const json = (data, status = 200) => ({ ok: status < 400, status, json: async () => data });
let previewResponse;

beforeEach(() => {
  previewResponse = json(PREVIEW);
  vi.stubGlobal('fetch', vi.fn(async url => (String(url).includes('/api/orders/import/preview') ? previewResponse : json(catalog))));
});

const csv = () => new File(['R,3,800,600\nC,0,150'], 'piezas.csv', { type: 'text/csv' });
const importCalls = () => fetch.mock.calls.filter(([url]) => String(url).includes('/api/orders/import'));

async function openImport() {
  const user = userEvent.setup();
  render(<FormularioPedido token="import-token" standalone />);
  await user.click(await screen.findByRole('button', { name: 'Importar CSV/XLSX' }));
  return user;
}

test('CA-05: el archivo se previsualiza con su resumen y sus filas, y después se elige el material', async () => {
  const user = await openImport();
  const panel = screen.getByRole('region', { name: 'Importar piezas desde archivo' });
  expect(within(panel).queryByLabelText('Tipo de vidrio para estas piezas')).not.toBeInTheDocument();

  await user.upload(within(panel).getByLabelText('Archivo CSV o XLSX'), csv());

  const table = await within(panel).findByRole('table', { name: 'Vista previa del archivo' });
  expect(within(panel).getByText(/3 filas · 2 válidas · 1 observadas/)).toBeInTheDocument();
  const rows = within(table).getAllByRole('row').slice(1).map(row => [...row.querySelectorAll('th, td')].map(cell => cell.textContent));
  expect(rows).toEqual([
    ['2', 'Rectángulo', '3', '800 × 600 mm', 'Válido', '—'],
    ['3', 'Polígono convexo', '1', '3 lados', 'Válido', '—'],
    ['4', 'Círculo', '—', '—', 'Observado', 'Cantidad debe ser un entero mayor a 0'],
  ]);

  const [[url, options]] = importCalls();
  expect(url).toMatch(/\/api\/orders\/import\/preview$/);
  expect(options.method).toBe('POST');
  expect(options.body).toBeInstanceOf(FormData);
  expect(options.body.get('archivo').name).toBe('piezas.csv');
  expect(options.headers).toEqual({ Authorization: 'Bearer import-token' });

  await user.selectOptions(within(panel).getByLabelText('Tipo de vidrio para estas piezas'), '7');
  const thickness = within(panel).getByLabelText('Espesor (mm)');
  expect(within(thickness).getAllByRole('option').map(option => option.textContent)).toEqual(['Espesor…', '5.5 mm', '6 mm']);
  await user.selectOptions(thickness, '6');
  expect(thickness).toHaveValue('6');

  expect(fetch.mock.calls.some(([url, options]) => String(url).endsWith('/api/orders') && options?.method === 'POST')).toBe(false);
});

test('un error del archivo completo se muestra con el mensaje del servidor y sin tabla', async () => {
  previewResponse = json({ detail: 'Selecciona un archivo .csv o .xlsx.' }, 422);
  const user = await openImport();
  await user.upload(screen.getByLabelText('Archivo CSV o XLSX'), csv());
  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent('No se pudo importar piezas.csv');
  expect(alert).toHaveTextContent('Selecciona un archivo .csv o .xlsx.');
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Archivo CSV o XLSX')).toHaveAccessibleDescription('No se pudo cargar piezas.csv.');
});

test('si falla otro archivo, el panel sigue mostrando el nombre del archivo de la vista previa', async () => {
  const user = await openImport();
  const panel = screen.getByRole('region', { name: 'Importar piezas desde archivo' });
  const input = within(panel).getByLabelText('Archivo CSV o XLSX');
  await user.upload(input, csv());
  await within(panel).findByRole('table', { name: 'Vista previa del archivo' });

  previewResponse = json({ detail: 'No se pudo leer el archivo. Verifica el formato.' }, 422);
  await user.upload(input, new File(['x'], 'roto.xlsx'));
  const alert = await within(panel).findByRole('alert');
  expect(alert).toHaveTextContent('No se pudo importar roto.xlsx');
  expect(alert).toHaveTextContent('Se mantiene la vista previa de piezas.csv.');
  expect(input).toHaveAccessibleDescription('Archivo cargado: piezas.csv');
});

test('un CSV con punto y coma explica que el formato usa comas', async () => {
  previewResponse = json({
    archivo: 'excel.csv', resumen: { total: 1, validas: 0, observadas: 1 },
    filas: [{ fila: 1, texto: 'R;3;800;600', estado: 'OBSERVADO', tipo_forma: null, cantidad: null, medidas: null, causas: ['Tipo de pieza desconocido', 'Falta la cantidad'] }],
  });
  const user = await openImport();
  await user.upload(screen.getByLabelText('Archivo CSV o XLSX'), csv());
  expect(await screen.findByText('El archivo usa punto y coma (;)')).toBeInTheDocument();
});

test('un archivo de más de 1 MB muestra el límite', async () => {
  previewResponse = json({ detail: 'El archivo supera el tamaño máximo de 1 MB.' }, 413);
  const user = await openImport();
  await user.upload(screen.getByLabelText('Archivo CSV o XLSX'), csv());
  expect(await screen.findByRole('alert')).toHaveTextContent('El archivo supera el tamaño máximo de 1 MB.');
});

test('el archivo cargado se muestra por nombre, el input no se vacía y el mismo archivo se puede volver a cargar', async () => {
  const user = await openImport();
  const panel = screen.getByRole('region', { name: 'Importar piezas desde archivo' });
  const input = within(panel).getByLabelText('Archivo CSV o XLSX');
  expect(input).toHaveAccessibleDescription('Aún no has cargado un archivo.');
  const file = csv();

  await user.upload(input, file);
  await within(panel).findByRole('table', { name: 'Vista previa del archivo' });
  // Regresión: antes el input se vaciaba al leerlo y el navegador mostraba
  // "No se ha seleccionado ningún archivo".
  expect(input.files).toHaveLength(1);
  expect(input.files[0].name).toBe('piezas.csv');
  expect(input).toHaveAccessibleDescription('Archivo cargado: piezas.csv');
  expect(within(panel).getByText('Cambiar archivo')).toBeInTheDocument();

  // El mismo objeto File: solo dispara onChange si el valor se vació al abrir el selector.
  await user.upload(input, file);
  await waitFor(() => expect(importCalls()).toHaveLength(2));
  await within(panel).findByRole('table', { name: 'Vista previa del archivo' });
  expect(input).toHaveAccessibleDescription('Archivo cargado: piezas.csv');
});

test('importar sin cliente avisa que hay que elegir uno para ver y guardar las piezas', async () => {
  previewResponse = json({ ...PREVIEW, resumen: { total: 2, validas: 2, observadas: 0 }, filas: PREVIEW.filas.slice(0, 2) });
  const user = await openImport();
  const panel = screen.getByRole('region', { name: 'Importar piezas desde archivo' });
  expect(within(panel).queryByText('Falta seleccionar cliente')).not.toBeInTheDocument();

  await user.upload(within(panel).getByLabelText('Archivo CSV o XLSX'), csv());
  await within(panel).findByRole('table', { name: 'Vista previa del archivo' });
  expect(within(panel).getByText('Falta seleccionar cliente')).toBeInTheDocument();
  expect(within(panel).getByText(/Elige un cliente en la parte superior para ver las piezas importadas/)).toBeInTheDocument();

  await user.selectOptions(within(panel).getByLabelText('Tipo de vidrio para estas piezas'), '7');
  await user.selectOptions(within(panel).getByLabelText('Espesor (mm)'), '6');
  await user.click(within(panel).getByRole('button', { name: 'Agregar al pedido' }));
  expect(screen.getByText('Se agregaron 2 piezas del archivo al pedido. Selecciona un cliente para verlas y guardar el pedido.'))
    .toBeInTheDocument();
});

test('cerrar la importación descarta la vista previa y devuelve el foco al botón', async () => {
  const user = await openImport();
  await user.upload(screen.getByLabelText('Archivo CSV o XLSX'), csv());
  await screen.findByRole('table');
  await user.click(screen.getByRole('button', { name: 'Cerrar importación' }));
  expect(screen.queryByRole('region', { name: 'Importar piezas desde archivo' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Importar CSV/XLSX' })).toHaveFocus();
  await user.click(screen.getByRole('button', { name: 'Importar CSV/XLSX' }));
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
});