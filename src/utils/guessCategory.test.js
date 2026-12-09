import { describe, expect, it } from 'vitest';
import { guessCategory } from './format';

describe('guessCategory', () => {
  it('reconoce nombres comunes', () => {
    expect(guessCategory('Supermercado')).toBe('Alimentación');
    expect(guessCategory('Farmacia Cruz Verde')).toBe('Salud');
    expect(guessCategory('Bencina')).toBe('Transporte');
    expect(guessCategory('Netflix')).toBe('Ocio');
    expect(guessCategory('Dividendo')).toBe('Vivienda');
    expect(guessCategory('Gastos comunes')).toBe('Vivienda');
  });
  it('ignora tildes mayúsculas y vacíos', () => {
    expect(guessCategory('ELECTRICIDAD luz')).toBe('Servicios Básicos');
    expect(guessCategory('Matrícula')).toBe('Educación');
    expect(guessCategory('   ')).toBeNull();
    expect(guessCategory('xyz')).toBeNull();
  });
});
