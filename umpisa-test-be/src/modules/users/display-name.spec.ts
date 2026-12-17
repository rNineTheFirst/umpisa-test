import { displayName } from './display-name.js';

describe('displayName', () => {
  const juan = { f_name: 'Juan', m_name: 'Santos', l_name: 'Dela Cruz' };

  it('FULL is first, middle and last', () => {
    expect(displayName(juan, 'FULL')).toBe('Juan Santos Dela Cruz');
  });

  it('FULL skips a missing middle name', () => {
    expect(displayName({ ...juan, m_name: null }, 'FULL')).toBe('Juan Dela Cruz');
  });

  it('DEFAULT is first and last', () => {
    expect(displayName(juan, 'DEFAULT')).toBe('Juan Dela Cruz');
  });

  it("COMPACT is first and the last name's initial", () => {
    expect(displayName(juan, 'COMPACT')).toBe('Juan D.');
  });

  it('COMPACT keeps a letter outside the BMP whole', () => {
    expect(displayName({ ...juan, l_name: '𝒜bc' }, 'COMPACT')).toBe('Juan 𝒜.');
  });
});
