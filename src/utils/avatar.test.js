import { describe, expect, it } from 'vitest';
import { isValidAvatar } from './avatar';

describe('isValidAvatar', () => {
  it('acepta un JPEG en base64', () => {
    expect(isValidAvatar('data:image/jpeg;base64,/9j/4AAQSkZJRg==')).toBe(true);
  });
  it('rechaza otras URL, SVG, scripts y tamaños excesivos', () => {
    expect(isValidAvatar('https://x.cl/a.jpg')).toBe(false);
    expect(isValidAvatar('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
    expect(isValidAvatar('javascript:alert(1)')).toBe(false);
    expect(isValidAvatar('data:image/jpeg;base64,' + 'A'.repeat(60000))).toBe(false);
    expect(isValidAvatar(null)).toBe(false);
  });
});
