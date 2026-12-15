import { useEffect, useRef, useState } from 'react';
import { Check, Pencil, Search, UserPlus } from 'lucide-react';
import { createClient, lookupDocument, searchClients, updateClient } from '../clients/clientsApi';
import { documentError, phoneError } from '../clients/clientValidation';
import { EmptyState, FeedbackMessage, LoadingState } from '../../shared/components/feedback';
import '../../shared/components/ui.css';
import './OrderClientSelector.css';

const emptyDraft = { nombre_razon_social: '', tipo_documento: '', numero_documento: '', telefono: '' };
// Observación docente: DNI, RUC y teléfono solo admiten números. Las letras y símbolos no se
// escriben en el campo, y un aviso explica por qué se descartaron.
const onlyDigits = (value) => value.replace(/[^0-9]/g, '');
const DIGITS_ONLY_MESSAGE = {
  search: 'El DNI o RUC solo admite números.',
  numero_documento: 'El número de documento solo admite números.',
  telefono: 'El teléfono solo admite números.',
};

// SUNAT: un RUC de baja o no habido no puede emitir ni recibir comprobantes con normalidad.
const rucWarning = (lookup) => {
  const estado = (lookup.estado || '').trim().toUpperCase();
  const condicion = (lookup.condicion || '').trim().toUpperCase();
  const problems = [estado && estado !== 'ACTIVO' ? estado : '', condicion && condicion !== 'HABIDO' ? condicion : ''].filter(Boolean);
  return problems.length ? `Atención: SUNAT indica que este RUC está ${problems.join(' y ')}. Confirma los datos con el cliente antes de registrarlo.` : '';
};
const documentLabel = (client) => [client.tipo_documento, client.numero_documento].filter(Boolean).join(' — ') || 'Sin documento';

export default function OrderClientSelector({ value, onChange, disabled, token }) {
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState('query');
  const [results, setResults] = useState(null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState(emptyDraft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  // Auditoría: con un documento repetido, ofrecer buscar ese cliente en vez de dejar al usuario sin salida.
  const [duplicateDocument, setDuplicateDocument] = useState('');
  // Edición: como en los sistemas de facturación, el documento queda fijo y solo se corrigen nombre y celular.
  const [editing, setEditing] = useState(null);
  const [lookup, setLookup] = useState(null);
  const autoName = useRef('');
  const controller = useRef(null);
  const searchInput = useRef(null);
  const selected = useRef(null);
  const nameInput = useRef(null);

  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (value) selected.current?.focus();
    else if (creating) nameInput.current?.focus();
  }, [value, creating]);

  const choose = (client, message = '') => {
    onChange(client);
    setCreating(false);
    setResults(null);
    setError('');
    setNotice(message);
  };

  const runSearch = async (text, searchMode) => {
    setFieldErrors({});
    controller.current?.abort();
    controller.current = new AbortController();
    setBusy(true);
    setResults(null);
    setError('');
    setNotice('');
    try {
      setResults(await searchClients(text, searchMode, { token, signal: controller.current.signal }));
    } catch (failure) {
      if (failure.name !== 'AbortError') setError(failure.message);
    } finally { setBusy(false); }
  };

  const searchDuplicate = () => {
    const documentNumber = duplicateDocument;
    setDuplicateDocument('');
    setCreating(false);
    setDraft(emptyDraft);
    setMode('document');
    setQuery(documentNumber);
    runSearch(documentNumber, 'document');
  };

  const search = async (event) => {
    event.preventDefault();
    if (busy || disabled || !query.trim()) return;
    if (mode === 'document' && !/^(?:[0-9]{8}|[0-9]{11})$/.test(query.trim())) {
      setFieldErrors({ search: 'Ingresa un DNI de 8 dígitos o un RUC de 11 dígitos.' });
      return;
    }
    await runSearch(query, mode);
  };

  const register = async (event) => {
    event.preventDefault();
    if (busy || disabled) return;
    const errors = {};
    // Antes el formulario no hacía nada si faltaba el nombre; ahora lo explica junto al campo.
    if (!draft.nombre_razon_social.trim()) errors.nombre_razon_social = 'Ingresa el nombre o la razón social.';
    if (!draft.tipo_documento) errors.tipo_documento = 'Selecciona DNI o RUC.';
    if (draft.tipo_documento) {
      const documentMessage = documentError(draft.tipo_documento, draft.numero_documento.trim());
      if (documentMessage) errors.numero_documento = documentMessage;
    }
    const phoneMessage = phoneError(draft.telefono.trim());
    if (phoneMessage) errors.telefono = phoneMessage;
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;
    setBusy(true);
    setError('');
    controller.current = new AbortController();
    try {
      const body = Object.fromEntries(Object.entries(draft).map(([key, text]) => [key, text.trim() || null]));
      const client = await createClient(body, { token, signal: controller.current.signal });
      choose(client, 'Cliente registrado y seleccionado para este pedido.');
      setDraft(emptyDraft);
      setLookup(null);
    } catch (failure) {
      if (failure.name !== 'AbortError') {
        setError(failure.message);
        if (failure.status === 409) setDuplicateDocument(draft.numero_documento.trim());
      }
    } finally { setBusy(false); }
  };

  // Como en los sistemas de facturación: al completar un DNI o RUC válido se consultan RENIEC/SUNAT
  // y se rellenan los datos. Si la consulta falla, se sigue escribiendo a mano.
  const autocomplete = async (documentType, number) => {
    controller.current?.abort();
    controller.current = new AbortController();
    setLookup({ state: 'loading' });
    try {
      const found = await lookupDocument(documentType, number, { token, signal: controller.current.signal });
      // No pisa un nombre que la persona ya escribió a mano.
      setDraft((current) => (current.numero_documento === number
        && (!current.nombre_razon_social.trim() || current.nombre_razon_social === autoName.current)
        ? { ...current, nombre_razon_social: found.nombre_razon_social } : current));
      autoName.current = found.nombre_razon_social;
      setLookup({ state: 'found', source: documentType === 'RUC' ? 'SUNAT' : 'RENIEC', ...found });
    } catch (failure) {
      if (failure.name !== 'AbortError') setLookup({ state: 'failed', message: failure.message });
    }
  };

  const saveEdit = async (event) => {
    event.preventDefault();
    if (busy || disabled) return;
    const name = editing.nombre_razon_social.trim();
    const phone = editing.telefono.trim();
    const errors = {};
    if (!name) errors.edit_nombre = 'Ingresa el nombre o la razón social.';
    const phoneMessage = phoneError(phone);
    if (phoneMessage) errors.edit_telefono = phoneMessage;
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;
    const body = {};
    if (name !== value.nombre_razon_social) body.nombre_razon_social = name;
    if ((phone || null) !== (value.telefono || null)) body.telefono = phone || null;
    if (!Object.keys(body).length) { setEditing(null); return; }
    setBusy(true);
    setError('');
    controller.current = new AbortController();
    try {
      const updated = await updateClient(value.id_cliente, body, { token, signal: controller.current.signal });
      onChange(updated);
      setEditing(null);
      setNotice('Datos del cliente actualizados.');
    } catch (failure) {
      if (failure.name !== 'AbortError') setError(failure.message);
    } finally { setBusy(false); }
  };

  return (
    <section className="orders-section order-client ng-ui" aria-labelledby="order-client-title">
      <h2 id="order-client-title">Cliente</h2>
      <p className="orders-section__description" id="order-client-help">Buscar por nombre, DNI o RUC. Selecciona un cliente o registra uno nuevo para guardar el pedido.</p>
      {error && <FeedbackMessage variant="error" title="No se pudo completar la operación de clientes">{error}</FeedbackMessage>}
      {error && creating && duplicateDocument && (
        <button type="button" className="ng-button" onClick={searchDuplicate} disabled={busy}>
          Buscar el cliente con el documento {duplicateDocument}
        </button>
      )}
      {notice && <FeedbackMessage variant="success">{notice}</FeedbackMessage>}
      {value && editing ? (
        <form onSubmit={saveEdit} aria-label="Editar datos del cliente" noValidate>
          <h3>Editar datos del cliente</h3>
          <p className="orders-section__description">{documentLabel(value)}. El documento no se puede cambiar; si está mal, registra un cliente nuevo.</p>
          <div className="ng-field-grid">
            <div className="ng-field">
              <label htmlFor="client-edit-nombre">Nombre o razón social</label>
              <input id="client-edit-nombre" className="ng-control" value={editing.nombre_razon_social} maxLength={150}
                disabled={disabled || busy} aria-invalid={!!fieldErrors.edit_nombre}
                aria-describedby={fieldErrors.edit_nombre ? 'client-edit-nombre-error' : undefined}
                onChange={(event) => { setEditing({ ...editing, nombre_razon_social: event.target.value }); setFieldErrors({}); }} />
              {fieldErrors.edit_nombre && <p id="client-edit-nombre-error" role="alert">{fieldErrors.edit_nombre}</p>}
            </div>
            <div className="ng-field">
              <label htmlFor="client-edit-telefono">Teléfono / celular</label>
              <input id="client-edit-telefono" className="ng-control" type="tel" inputMode="numeric" pattern="[0-9]*" maxLength={9}
                value={editing.telefono} disabled={disabled || busy} aria-invalid={!!fieldErrors.edit_telefono}
                aria-describedby={fieldErrors.edit_telefono ? 'client-edit-telefono-error' : undefined}
                onChange={(event) => {
                  const typed = event.target.value;
                  const next = onlyDigits(typed);
                  setEditing({ ...editing, telefono: next });
                  setFieldErrors(next !== typed ? { edit_telefono: DIGITS_ONLY_MESSAGE.telefono } : {});
                }} />
              {fieldErrors.edit_telefono && <p id="client-edit-telefono-error" role="alert">{fieldErrors.edit_telefono}</p>}
            </div>
          </div>
          <div className="ng-action-bar">
            <button type="button" className="ng-button" disabled={busy} onClick={() => { setEditing(null); setFieldErrors({}); setError(''); }}>Cancelar</button>
            <button className="ng-button ng-button--primary" disabled={disabled || busy} aria-busy={busy}>
              {busy ? 'Guardando…' : 'Guardar cambios'}
            </button>
          </div>
        </form>
      ) : value ? (
        <div className="order-client__selected" ref={selected} tabIndex={-1} aria-label="Cliente seleccionado">
          <div>
            <p><Check size={18} aria-hidden="true" /> Cliente seleccionado</p>
            <strong>{value.nombre_razon_social}</strong>
            <p>{documentLabel(value)}{value.telefono ? ` · Cel. ${value.telefono}` : ''} · {value.estado ? 'Activo' : 'Inactivo'}</p>
          </div>
          <button type="button" className="ng-button" disabled={disabled || busy} onClick={() => {
            setEditing({ nombre_razon_social: value.nombre_razon_social ?? '', telefono: value.telefono ?? '' });
            setNotice(''); setError(''); setFieldErrors({});
          }}><Pencil size={16} aria-hidden="true" /> Editar datos</button>
          <button type="button" className="ng-button" disabled={disabled || busy} onClick={() => {
            choose(null);
            requestAnimationFrame(() => searchInput.current?.focus());
          }}>Cambiar cliente</button>
        </div>
      ) : creating ? (
        <form onSubmit={register} aria-label="Registrar nuevo cliente" noValidate>
          <h3>Registrar nuevo cliente</h3>
          <div className="ng-field-grid">
            {Object.entries({ tipo_documento: 'Tipo de documento', numero_documento: 'Número de documento',
              nombre_razon_social: 'Nombre o razón social', telefono: 'Teléfono / celular' }).map(([key, label]) => (
              <div className="ng-field" key={key}>
                <label htmlFor={`client-${key}`}>{label}</label>
                {key === 'tipo_documento' ? <select id={`client-${key}`} className="ng-control" value={draft[key]} disabled={disabled || busy}
                  aria-invalid={!!fieldErrors[key]} aria-describedby={fieldErrors[key] ? `client-${key}-error` : undefined}
                  onChange={(event) => {
                    controller.current?.abort();
                    const staleName = autoName.current && draft.nombre_razon_social === autoName.current;
                    autoName.current = '';
                    setDraft({ ...draft, tipo_documento: event.target.value, numero_documento: '',
                      ...(staleName ? { nombre_razon_social: '' } : {}) }); setFieldErrors({}); setLookup(null);
                  }}>
                  <option value="" disabled>Selecciona un tipo</option><option value="DNI">DNI</option><option value="RUC">RUC</option>
                </select> : <input id={`client-${key}`} className="ng-control" value={draft[key]}
                  ref={key === 'nombre_razon_social' ? nameInput : undefined}
                  type={key === 'telefono' ? 'tel' : 'text'} required={key === 'nombre_razon_social'}
                  inputMode={key === 'telefono' || key === 'numero_documento' ? 'numeric' : undefined}
                  maxLength={key === 'telefono' ? 9 : key === 'numero_documento' ? (draft.tipo_documento === 'DNI' ? 8 : 11) : 150}
                  disabled={disabled || busy || key === 'numero_documento' && !draft.tipo_documento}
                  aria-invalid={!!fieldErrors[key]} aria-describedby={fieldErrors[key] ? `client-${key}-error` : undefined}
                  pattern={key === 'telefono' || key === 'numero_documento' ? '[0-9]*' : undefined}
                  onChange={(event) => {
                    const typed = event.target.value;
                    const numeric = key === 'telefono' || key === 'numero_documento';
                    const next = numeric ? onlyDigits(typed) : typed;
                    // Si cambia el número, el nombre que trajo RENIEC/SUNAT ya no corresponde: se borra.
                    const staleName = key === 'numero_documento' && next !== draft.numero_documento
                      && autoName.current && draft.nombre_razon_social === autoName.current;
                    if (staleName) autoName.current = '';
                    setDraft({ ...draft, [key]: next, ...(staleName ? { nombre_razon_social: '' } : {}) });
                    if (error) { setError(''); setDuplicateDocument(''); }
                    setFieldErrors({ ...fieldErrors, [key]: numeric && next !== typed ? DIGITS_ONLY_MESSAGE[key] : '' });
                    if (key === 'numero_documento') {
                      const complete = next.length === (draft.tipo_documento === 'DNI' ? 8 : 11);
                      const invalid = complete ? documentError(draft.tipo_documento, next) : '';
                      if (invalid) { controller.current?.abort(); setLookup(null); setFieldErrors({ ...fieldErrors, numero_documento: invalid }); }
                      else if (complete) autocomplete(draft.tipo_documento, next);
                      else { controller.current?.abort(); setLookup(null); }
                    }
                  }} />}
                {fieldErrors[key] && <p id={`client-${key}-error`} role="alert">{fieldErrors[key]}</p>}
                {key === 'numero_documento' && lookup?.state === 'loading' && <p role="status">Consultando {draft.tipo_documento === 'RUC' ? 'SUNAT' : 'RENIEC'}…</p>}
                {key === 'numero_documento' && lookup?.state === 'failed' && <p role="status">{lookup.message}</p>}
                {key === 'numero_documento' && lookup?.state === 'found' && (
                  <p role="status">
                    Datos de {lookup.source}{[lookup.estado, lookup.condicion].filter(Boolean).length ? ` (${[lookup.estado, lookup.condicion].filter(Boolean).join(' / ')})` : ''}.
                    {lookup.direccion ? ` Dirección fiscal: ${lookup.direccion}.` : ''} Revisa el nombre antes de registrar.
                  </p>
                )}
                {key === 'numero_documento' && lookup?.state === 'found' && rucWarning(lookup) && (
                  <p role="alert" className="ng-client-warning">{rucWarning(lookup)}</p>
                )}
              </div>
            ))}
          </div>
          <div className="ng-action-bar">
            <button type="button" className="ng-button" disabled={disabled || busy} onClick={() => {
              setCreating(false); setError(''); requestAnimationFrame(() => searchInput.current?.focus());
            }}>Volver a buscar</button>
            <button className="ng-button ng-button--primary" disabled={disabled || busy} aria-busy={busy}>
              {busy ? 'Registrando cliente…' : 'Registrar y seleccionar'}
            </button>
          </div>
        </form>
      ) : (
        <>
          <form className="order-client__search" onSubmit={search} aria-label="Buscar cliente">
            <div className="ng-field">
              <label htmlFor="client-mode">Buscar por</label>
              <select id="client-mode" className="ng-control" value={mode} disabled={disabled || busy}
                onChange={(event) => {
                  const next = event.target.value;
                  setMode(next);
                  setResults(null);
                  setFieldErrors({});
                  if (next === 'document') setQuery((current) => onlyDigits(current).slice(0, 11));
                }}>
                <option value="query">Nombre o razón social</option>
                <option value="document">DNI o RUC</option>
              </select>
            </div>
            <div className="ng-field">
              <label htmlFor="client-search">{mode === 'document' ? 'Documento del cliente' : 'Nombre del cliente'}</label>
              <input id="client-search" className="ng-control" ref={searchInput} value={query} disabled={disabled || busy}
                inputMode={mode === 'document' ? 'numeric' : undefined} pattern={mode === 'document' ? '[0-9]*' : undefined}
                maxLength={mode === 'document' ? 11 : 150}
                aria-invalid={!!fieldErrors.search} aria-describedby={fieldErrors.search ? 'client-search-error' : undefined}
                onChange={(event) => {
                  const typed = event.target.value;
                  const next = mode === 'document' ? onlyDigits(typed).slice(0, 11) : typed;
                  setQuery(next);
                  setResults(null);
                  setFieldErrors(next !== typed ? { search: DIGITS_ONLY_MESSAGE.search } : {});
                }} />
              {fieldErrors.search && <p id="client-search-error" role="alert">{fieldErrors.search}</p>}
            </div>
            <button className="ng-button ng-button--primary" disabled={disabled || busy || !query.trim()} aria-busy={busy}>
              <Search size={18} aria-hidden="true" /> Buscar
            </button>
          </form>
          {busy && <LoadingState>Buscando clientes…</LoadingState>}
          {results?.length === 0 && <EmptyState title="No se encontraron clientes" description="Prueba otro nombre o documento, o registra un cliente nuevo." />}
          {results?.length > 0 && <>
            <p role="status">Resultados: {results.length}</p>
            <ul className="order-client__results" aria-label="Resultados de clientes">
              {results.map((client) => <li key={client.id_cliente}>
                <div><strong>{client.nombre_razon_social}</strong><p>{documentLabel(client)} · {client.estado ? 'Activo' : 'Inactivo'}</p></div>
                <button type="button" className="ng-button" disabled={disabled || busy} aria-label={`Seleccionar ${client.nombre_razon_social}`}
                  onClick={() => choose(client)}>Seleccionar</button>
              </li>)}
            </ul>
          </>}
          <button type="button" className="ng-button order-client__register" disabled={disabled || busy} onClick={() => {
            setCreating(true); setError(''); setNotice('');
          }}><UserPlus size={18} aria-hidden="true" /> Registrar nuevo cliente</button>
        </>
      )}
    </section>
  );
}
