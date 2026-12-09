import { describe, expect, it } from 'vitest';
import { getDueAlerts } from './due';

const e = (over) => ({ id: 'x', name: 'Luz', amount: 45000, paid: false, dueDay: 15, ...over });
const day = (d) => new Date(2026, 11, d); // diciembre 2026

describe('getDueAlerts', () => {
  it('avisa 3 días antes con nombre, día y monto', () => {
    const { alerts } = getDueAlerts([e()], day(12));
    expect(alerts[0].text).toBe('Se vence Luz el 15 (en 3 días): $45.000');
    expect(alerts[0].tone).toBe('warn');
  });
  it('no avisa antes de la ventana, ni lo pagado, ni lo sin vencimiento', () => {
    expect(getDueAlerts([e()], day(11)).alerts).toEqual([]);
    expect(getDueAlerts([e({ paid: true })], day(15)).alerts).toEqual([]);
    expect(getDueAlerts([e({ dueDay: undefined })], day(15)).alerts).toEqual([]);
  });
  it('mañana, hoy y atrasado', () => {
    expect(getDueAlerts([e()], day(14)).alerts[0].text).toContain('vence mañana, el 15');
    expect(getDueAlerts([e()], day(15)).alerts[0].text).toBe('Luz vence hoy: $45.000');
    const late = getDueAlerts([e()], day(17)).alerts[0];
    expect(late.text).toBe('Luz venció el 15 (hace 2 días): $45.000');
    expect(late.tone).toBe('bad');
  });
  it('omite el monto si es 0 y ajusta el día 31 en meses cortos', () => {
    expect(getDueAlerts([e({ amount: 0 })], day(15)).alerts[0].text).toBe('Luz vence hoy');
    const feb = new Date(2026, 1, 27);
    expect(getDueAlerts([e({ dueDay: 31 })], feb).alerts[0].text).toContain('vence mañana, el 28');
  });
  it('ordena por urgencia y limita a 3', () => {
    const list = [10, 14, 12, 13, 15].map((d, i) => e({ id: `i${i}`, name: `G${d}`, dueDay: d }));
    const { alerts, extra } = getDueAlerts(list, day(12));
    expect(alerts.map((a) => a.id)).toEqual(['i0', 'i2', 'i3']);
    expect(extra).toBe(2);
  });
});
