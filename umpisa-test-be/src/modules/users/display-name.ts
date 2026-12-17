import type { NameFormat } from '../auth/users.repository.js';

interface NameParts {
  f_name: string;
  m_name: string | null;
  l_name: string;
}

/**
 * The name a profile shows, in the user's chosen format:
 * FULL "First Middle Last", DEFAULT "First Last", COMPACT "First L.".
 */
export function displayName({ f_name, m_name, l_name }: NameParts, format: NameFormat) {
  switch (format) {
    case 'FULL':
      return [f_name, m_name, l_name].filter(Boolean).join(' ');
    case 'COMPACT':
      // First character by code point, so a letter outside the BMP isn't cut in half.
      return `${f_name} ${Array.from(l_name)[0] ?? ''}.`;
    default:
      return `${f_name} ${l_name}`;
  }
}
