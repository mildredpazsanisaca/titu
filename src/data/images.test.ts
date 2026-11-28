import { describe, expect, it } from 'vitest';
import { imagePath, MAX_IMAGE_BYTES, validateImage } from './images';

describe('validateImage', () => {
  it.each([
    ['image/png', 'png'],
    ['image/jpeg', 'jpg'],
    ['image/gif', 'gif'],
    ['image/webp', 'webp'],
  ])('acepta %s con extensión %s', (type, ext) => {
    expect(validateImage({ type, size: 100 })).toBe(ext);
  });

  it.each(['image/svg+xml', 'application/pdf', 'text/html', '', 'toString'])('rechaza el tipo "%s"', type => {
    expect(() => validateImage({ type, size: 100 })).toThrow('Formato no permitido');
  });

  it('acepta exactamente 5 MB y rechaza un byte más', () => {
    expect(validateImage({ type: 'image/png', size: MAX_IMAGE_BYTES })).toBe('png');
    expect(() => validateImage({ type: 'image/png', size: MAX_IMAGE_BYTES + 1 })).toThrow('5 MB');
  });

  it('rechaza archivos vacíos', () => {
    expect(() => validateImage({ type: 'image/png', size: 0 })).toThrow('vacío');
  });

  it('deriva la extensión del tipo MIME, no del nombre', () => {
    const file = new File([new Uint8Array([1])], 'foto.exe', { type: 'image/jpeg' });
    expect(validateImage(file)).toBe('jpg');
  });
});

describe('imagePath', () => {
  it('genera la ruta usuario/tablero/tarjeta/uuid.ext', () => {
    expect(imagePath('u', 'b', 'c', 'png')).toMatch(/^u\/b\/c\/[0-9a-f-]{36}\.png$/);
  });
});
