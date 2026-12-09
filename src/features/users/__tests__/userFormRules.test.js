import { describe, expect, it } from 'vitest';
import { EMPTY_FORM, validateUserForm } from '../userFormRules';

const valid = { ...EMPTY_FORM, nombres: 'Álvaro', apellidos: 'Pérez', dni: '71234567', password: 'secreto123', id_rol: '2' };

describe('validateUserForm (alineado con users/domain/rules.py)', () => {
  it('acepta un alta válida con nombre acentuado', () => {
    expect(validateUserForm(valid, { isEditing: false })).toEqual({});
  });

  it('exige que el nombre empiece con letra para generar el usuario', () => {
    expect(validateUserForm({ ...valid, nombres: '1Ana' }, { isEditing: false }).nombres).toMatch(/empezar con una letra/);
  });

  it('limita nombres y apellidos a 100 caracteres', () => {
    const long = 'a'.repeat(101);
    const errors = validateUserForm({ ...valid, nombres: long, apellidos: long }, { isEditing: false });
    expect(errors.nombres).toMatch(/como máximo 100/);
    expect(errors.apellidos).toMatch(/como máximo 100/);
  });

  it('limita la contraseña a 72 bytes (bcrypt)', () => {
    expect(validateUserForm({ ...valid, password: 'ñ'.repeat(40) }, { isEditing: false }).password).toMatch(/demasiado larga/);
    expect(validateUserForm({ ...valid, password: 'a'.repeat(72) }, { isEditing: false }).password).toBeUndefined();
  });
});
