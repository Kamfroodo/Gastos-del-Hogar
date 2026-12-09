import { describe, expect, it } from 'vitest';
import { getCalendarEvents, getMonthGrid } from './calendar';

const item = (o) => ({ id: 'a', name: 'Luz', amount: 45000, paid: false, dueDay: 15, ...o });

describe('getCalendarEvents', () => {
  it('ordena por día y clasifica el estado', () => {
    const ev = getCalendarEvents(
      [item({ id: 'b', name: 'Agua', dueDay: 20 }), item(), item({ id: 'c', name: 'Gas', dueDay: 5, paid: true })],
      2026, 12, 15
    );
    expect(ev.map((e) => [e.name, e.day, e.status])).toEqual([
      ['Gas', 5, 'paid'],
      ['Luz', 15, 'pending'],
      ['Agua', 20, 'pending'],
    ]);
  });
  it('marca atrasado solo con día de hoy y sin pagar; ignora sin vencimiento', () => {
    expect(getCalendarEvents([item()], 2026, 12, 20)[0].status).toBe('late');
    expect(getCalendarEvents([item()], 2026, 12, null)[0].status).toBe('pending');
    expect(getCalendarEvents([item({ dueDay: undefined })], 2026, 12)).toEqual([]);
  });
  it('ajusta el día 31 a meses cortos', () => {
    expect(getCalendarEvents([item({ dueDay: 31 })], 2026, 2)[0].day).toBe(28);
  });
});

describe('getMonthGrid', () => {
  it('semanas completas de lunes a domingo', () => {
    const weeks = getMonthGrid(2026, 12); // 1 dic 2026 = martes
    expect(weeks[0].slice(0, 3)).toEqual([null, 1, 2]);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks.flat().filter(Boolean)).toHaveLength(31);
  });
});
