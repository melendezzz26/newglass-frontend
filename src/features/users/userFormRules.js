// Comprobaciones del formulario para avisar junto a cada campo antes de enviar.
// Solo mejoran los mensajes: las reglas que deciden son las del backend.
const DNI_PATTERN = /^[0-9]{8}$/;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_BYTES = 72; // Límite de bcrypt en el backend: se cuenta en bytes, no en letras.
const MAX_NAME_LENGTH = 100;

// El backend genera el usuario con la inicial del primer nombre (sin tilde) y el DNI.
function startsWithLetter(value) {
  const initial = value.trim().normalize('NFD').charAt(0).toUpperCase();
  return initial >= 'A' && initial <= 'Z';
}

function byteLength(value) {
  return new TextEncoder().encode(value).length;
}

export const EMPTY_FORM = { nombres: '', apellidos: '', dni: '', password: '', id_rol: '' };

export function validateUserForm(values, { isEditing }) {
  const errors = {};
  const nombres = values.nombres.split(/\s+/).filter(Boolean).join(' ');
  const apellidos = values.apellidos.split(/\s+/).filter(Boolean).join(' ');
  if (!nombres) errors.nombres = 'Ingresa los nombres.';
  else if (nombres.length > MAX_NAME_LENGTH) errors.nombres = `Los nombres admiten como máximo ${MAX_NAME_LENGTH} caracteres.`;
  else if (!isEditing && !startsWithLetter(nombres)) errors.nombres = 'Los nombres deben empezar con una letra: con ella se genera el usuario de acceso.';
  if (!apellidos) errors.apellidos = 'Ingresa los apellidos.';
  else if (apellidos.length > MAX_NAME_LENGTH) errors.apellidos = `Los apellidos admiten como máximo ${MAX_NAME_LENGTH} caracteres.`;
  if (!isEditing && !DNI_PATTERN.test(values.dni)) errors.dni = 'El DNI debe tener exactamente 8 dígitos.';
  if (!values.id_rol) errors.id_rol = 'Selecciona un rol.';

  const passwordIsRequired = !isEditing;
  if (passwordIsRequired && !values.password) {
    errors.password = 'Ingresa una contraseña.';
  } else if (values.password && values.password.length < MIN_PASSWORD_LENGTH) {
    errors.password = `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`;
  } else if (values.password && byteLength(values.password) > MAX_PASSWORD_BYTES) {
    errors.password = 'La contraseña es demasiado larga. Usa menos caracteres o menos tildes y símbolos.';
  }
  return errors;
}
