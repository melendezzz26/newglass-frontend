// Importación de varios pedidos desde un CSV (auditoría 12/2026).
// Lógica pura: separar columnas, agrupar filas por pedido y armar el cuerpo de POST /api/orders.
// Las medidas de cada pieza las interpreta el backend (mismo formato TIPO,CANTIDAD,MEDIDAS de HU-018).

export const BULK_ORDERS_HEADER = ['PEDIDO', 'DOCUMENTO_CLIENTE', 'TIPO_VIDRIO', 'ESPESOR', 'TIPO', 'CANTIDAD', 'MEDIDAS'];
export const MAX_BULK_ROWS = 500;
export const BULK_ORDERS_TEMPLATE = [
  BULK_ORDERS_HEADER.join(','),
  '1,20000000001,Incoloro,6,R,2,1200,800',
  '1,20000000001,Incoloro,6,C,1,300',
  '2,45678901,Incoloro,6,P,1,{{0,0},{600,0},{600,400},{0,400}}',
].join('\n');

const normalize = value => String(value ?? '').trim();
const fold = value => normalize(value).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

// Separa las 4 primeras columnas; el resto de la línea es la pieza tal cual (TIPO,CANTIDAD,MEDIDAS).
function splitLine(line) {
  const separator = line.includes(';') ? ';' : ',';
  const parts = [];
  let rest = line;
  for (let column = 0; column < 4; column += 1) {
    const index = rest.indexOf(separator);
    if (index === -1) return null;
    parts.push(rest.slice(0, index).replace(/"/g, '').trim());
    rest = rest.slice(index + 1);
  }
  return { parts, piece: rest.trim() };
}

export function parseBulkOrdersCsv(text) {
  const lines = String(text ?? '').replace(/^\uFEFF/, '').split(/\r?\n/)
    .map((line, index) => ({ fila: index + 1, line }))
    .filter(({ line }) => line.replace(/[,;\s]/g, '') !== '');
  if (!lines.length) return { rows: [], error: 'El archivo está vacío.' };
  const first = splitLine(lines[0].line);
  const hasHeader = first && fold(first.parts[0]) === 'PEDIDO';
  const data = hasHeader ? lines.slice(1) : lines;
  if (!data.length) return { rows: [], error: 'El archivo no tiene filas de piezas.' };
  if (data.length > MAX_BULK_ROWS) return { rows: [], error: `El archivo supera el máximo de ${MAX_BULK_ROWS} filas.` };
  const rows = data.map(({ fila, line }) => {
    const split = splitLine(line);
    if (!split || !split.piece) {
      return { fila, texto: line, error: 'Faltan columnas: PEDIDO, DOCUMENTO_CLIENTE, TIPO_VIDRIO, ESPESOR, TIPO, CANTIDAD y MEDIDAS.' };
    }
    const [pedido, documento, vidrio, espesor] = split.parts;
    return { fila, texto: line, pedido, documento, vidrio, espesor, pieza: split.piece };
  });
  return { rows, error: '' };
}

const number = value => Number(normalize(value).replace(',', '.'));

function findMaterial(materials, name, thickness) {
  const material = materials.find(item => fold(item.nombre) === fold(name));
  if (!material) return { error: `No existe el tipo de vidrio "${name}".` };
  const espesor = (material.espesores_mm ?? []).map(Number).find(value => Math.abs(value - number(thickness)) < 1e-9);
  if (espesor === undefined) return { error: `${material.nombre} no está disponible en ${thickness} mm.` };
  return { id_tipo_vidrio: material.id_tipo_vidrio, espesor_mm: espesor, nombre: material.nombre };
}

const pieceBody = (validated, material) => ({
  id_tipo_vidrio: material.id_tipo_vidrio,
  espesor_mm: material.espesor_mm,
  tipo_forma: validated.tipo_forma,
  cantidad: validated.cantidad,
  ...validated.medidas,
});

// rows: filas del CSV; validated: respuesta de /api/orders/import/validate (por número de fila).
export function buildBulkOrders(rows, validated, clients, materials) {
  const byRow = new Map((validated?.filas ?? []).map(row => [row.fila, row]));
  const byDocument = new Map(clients.filter(client => client.numero_documento)
    .map(client => [normalize(client.numero_documento), client]));
  const orders = new Map();
  for (const row of rows) {
    const key = normalize(row.pedido) || `fila ${row.fila}`;
    if (!orders.has(key)) orders.set(key, { pedido: key, cliente: null, piezas: [], unidades: 0, errores: [] });
    const order = orders.get(key);
    if (row.error) { order.errores.push(`Fila ${row.fila}: ${row.error}`); continue; }
    const client = byDocument.get(normalize(row.documento));
    if (!client) order.errores.push(`Fila ${row.fila}: no hay un cliente registrado con el documento ${row.documento || '(vacío)'}.`);
    else if (order.cliente && order.cliente.id_cliente !== client.id_cliente) {
      order.errores.push(`Fila ${row.fila}: el pedido ${key} tiene filas de clientes distintos.`);
    } else order.cliente = client;
    const material = findMaterial(materials, row.vidrio, row.espesor);
    if (material.error) order.errores.push(`Fila ${row.fila}: ${material.error}`);
    const piece = byRow.get(row.fila);
    if (!piece || piece.estado !== 'VALIDO') {
      order.errores.push(`Fila ${row.fila}: ${(piece?.causas ?? ['pieza inválida']).join('; ')}.`);
    } else if (!material.error) {
      order.piezas.push(pieceBody(piece, material));
      order.unidades += piece.cantidad;
    }
  }
  return [...orders.values()].map(order => ({
    ...order,
    body: order.errores.length || !order.cliente ? null : { id_cliente: order.cliente.id_cliente, piezas: order.piezas },
  }));
}
