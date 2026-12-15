// Reglas de documentos peruanos que se revisan antes de enviar al servidor.
// RUC: 11 dígitos, empieza con 10, 15, 16, 17 o 20 y su último dígito es el verificador de SUNAT.
// DNI: 8 dígitos (RENIEC no publica otra regla; solo su consulta confirma que exista).
const RUC_PREFIXES = ['10', '15', '16', '17', '20'];
const RUC_WEIGHTS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

export function isValidRuc(number) {
  if (!/^[0-9]{11}$/.test(number) || !RUC_PREFIXES.includes(number.slice(0, 2))) return false;
  const sum = RUC_WEIGHTS.reduce((total, weight, index) => total + weight * Number(number[index]), 0);
  const check = (11 - (sum % 11)) % 10;
  return check === Number(number[10]);
}

export function documentError(type, number) {
  if (!type) return 'Selecciona DNI o RUC.';
  if (type === 'DNI') return /^[0-9]{8}$/.test(number) ? '' : 'El DNI debe contener exactamente 8 dígitos.';
  if (!/^[0-9]{11}$/.test(number)) return 'El RUC debe contener exactamente 11 dígitos.';
  if (!RUC_PREFIXES.includes(number.slice(0, 2))) return 'El RUC debe empezar con 10, 15, 16, 17 o 20.';
  return isValidRuc(number) ? '' : 'El RUC no es válido: revisa el último dígito (dígito verificador de SUNAT).';
}

export function phoneError(phone) {
  if (!phone) return '';
  if (!/^[0-9]{9}$/.test(phone)) return 'El celular debe contener exactamente 9 dígitos.';
  return phone.startsWith('9') ? '' : 'El celular debe empezar con 9.';
}
