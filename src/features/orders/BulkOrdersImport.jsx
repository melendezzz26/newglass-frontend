import { useEffect, useId, useRef, useState } from 'react';
import { FileUp, ListPlus } from 'lucide-react';
import { FeedbackMessage, LoadingState } from '../../shared/components/feedback';
import { listClients } from '../clients/clientsApi';
import { BULK_ORDERS_HEADER, BULK_ORDERS_TEMPLATE, buildBulkOrders, parseBulkOrdersCsv } from './bulkOrdersModel';
import { createOrder, listOrderMaterials, validateImport } from './ordersApi';
import './BulkImportPanel.css';

// Registra varios pedidos de una vez: cada fila es una pieza y la columna PEDIDO agrupa las filas.
// Primero se muestra la vista previa; nada se guarda hasta pulsar «Registrar».
export default function BulkOrdersImport({ token, onClose, onDone, onSubmittingChange }) {
  const [state, setState] = useState({ step: 'idle' });
  const [progress, setProgress] = useState(null);
  const controller = useRef(null);
  const fileId = useId();
  const templateHref = `data:text/csv;charset=utf-8,${encodeURIComponent(BULK_ORDERS_TEMPLATE)}`;

  useEffect(() => () => controller.current?.abort(), []);

  async function handleFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    controller.current?.abort();
    controller.current = new AbortController();
    const { signal } = controller.current;
    setState({ step: 'loading', fileName: file.name });
    try {
      const parsed = parseBulkOrdersCsv(await file.text());
      if (parsed.error) { setState({ step: 'error', fileName: file.name, message: parsed.error }); return; }
      const pieces = parsed.rows.filter(row => !row.error);
      const [validated, clients, materials] = await Promise.all([
        pieces.length ? validateImport({ archivo: file.name, filas: pieces.map(row => ({ fila: row.fila, texto: row.pieza })) },
          { signal, token }) : { filas: [] },
        listClients({ signal, token }),
        listOrderMaterials({ signal, token }),
      ]);
      const orders = buildBulkOrders(parsed.rows, validated, clients, materials.filter(item => item.estado !== false));
      setState({ step: 'preview', fileName: file.name, orders });
    } catch (error) {
      if (error.name !== 'AbortError') setState({ step: 'error', fileName: file.name, message: error.message });
    }
  }

  async function register() {
    const ready = state.orders.filter(order => order.body);
    onSubmittingChange?.(true);
    const results = [];
    setProgress({ done: 0, total: ready.length });
    for (const order of ready) {
      try {
        const created = await createOrder(order.body, { token });
        results.push({ pedido: order.pedido, id: created.id_pedido });
      } catch (error) {
        results.push({ pedido: order.pedido, error: error.message });
      }
      setProgress({ done: results.length, total: ready.length });
    }
    onSubmittingChange?.(false);
    setState(current => ({ ...current, step: 'done', results }));
    onDone?.(results);
  }

  const orders = state.orders ?? [];
  const ready = orders.filter(order => order.body);
  const observed = orders.length - ready.length;

  return (
    <section className="orders-import" aria-labelledby={`${fileId}-title`}>
      <h3 id={`${fileId}-title`}>Importar varios pedidos (CSV)</h3>
      <p>
        Una fila por pieza. Columnas: <code>{BULK_ORDERS_HEADER.join(',')}</code>. Las filas con el mismo número
        de PEDIDO forman un pedido. El cliente debe estar registrado (DNI o RUC). Se aceptan comas o punto y coma.
      </p>
      <p><a href={templateHref} download="plantilla-pedidos.csv">Descargar plantilla</a></p>
      <label className="ng-button orders-import__file-button" htmlFor={fileId}>
        <FileUp size={18} aria-hidden="true" /> {state.fileName ? 'Elegir otro archivo' : 'Elegir archivo CSV'}
      </label>
      <input id={fileId} type="file" accept=".csv,text/csv" hidden aria-label="Archivo CSV de pedidos"
        disabled={state.step === 'loading' || progress?.done < progress?.total}
        onClick={event => { event.currentTarget.value = ''; }} onChange={handleFile} />
      {state.fileName && <p>Archivo: {state.fileName}</p>}
      {state.step === 'loading' && <LoadingState>Revisando el archivo…</LoadingState>}
      {state.step === 'error' && <FeedbackMessage variant="error">{state.message}</FeedbackMessage>}

      {(state.step === 'preview' || state.step === 'done') && (
        <>
          <p role="status">
            {orders.length} {orders.length === 1 ? 'pedido' : 'pedidos'} en el archivo: {ready.length} listos
            {observed ? ` y ${observed} con observaciones (no se registran)` : ''}.
          </p>
          <div className="orders-import__table-scroll">
            <table className="orders-import__table">
              <thead><tr><th>Pedido</th><th>Cliente</th><th>Piezas</th><th>Unidades</th><th>Estado</th></tr></thead>
              <tbody>
                {orders.map(order => {
                  const result = state.results?.find(item => item.pedido === order.pedido);
                  return (
                    <tr key={order.pedido}>
                      <td>{order.pedido}</td>
                      <td>{order.cliente?.nombre_razon_social ?? '—'}</td>
                      <td>{order.piezas.length}</td>
                      <td>{order.unidades}</td>
                      <td>
                        {result?.id ? `Registrado como #${result.id}` : result?.error ? `No se registró: ${result.error}`
                          : order.errores.length ? order.errores.join(' ') : 'Listo'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {progress && progress.done < progress.total && (
        <p role="status">Registrando {progress.done + 1} de {progress.total}…</p>
      )}
      {state.step === 'done' && (
        <FeedbackMessage variant={state.results.some(item => item.error) ? 'error' : 'success'}>
          Se registraron {state.results.filter(item => item.id).length} de {state.results.length} pedidos.
        </FeedbackMessage>
      )}

      <div className="ng-action-bar">
        <button type="button" className="ng-button" onClick={onClose} disabled={progress?.done < progress?.total}>
          {state.step === 'done' ? 'Cerrar' : 'Cancelar'}
        </button>
        {state.step === 'preview' && (
          <button type="button" className="ng-button ng-button--primary" disabled={!ready.length} onClick={register}>
            <ListPlus size={18} aria-hidden="true" /> Registrar {ready.length} {ready.length === 1 ? 'pedido' : 'pedidos'}
          </button>
        )}
      </div>
    </section>
  );
}
