/**
 * Limpia y normaliza el texto de sinopsis proveniente de APIs de anime (AniList, MAL, etc.).
 * Elimina etiquetas HTML residuales, marcadores de spoilers, decodifica entidades comunes
 * y normaliza saltos de línea repetidos.
 *
 * @param {string} raw - Texto sin procesar de la sinopsis
 * @returns {string} Texto limpio y formateado para lectura
 */
export function cleanSynopsis(raw) {
  if (!raw || typeof raw !== 'string') return '';

  const trimmed = raw.trim();
  if (/^(no description available\.?|sinopsis no disponible\.?)$/i.test(trimmed)) {
    return '';
  }

  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    // 2. Convertir cierres de bloques en saltos dobles antes de purgar tags
    .replace(/<\/(p|div|section)>/gi, '\n\n')
    .replace(/<\/?[a-z][a-z0-9]*[^<>]*>/gi, '')
    // 4. Desenvolver marcas de spoilers de AniList (~!texto!~)
    .replace(/~!(.*?)!~/gs, '$1')
    // 5. Decodificar entidades HTML específicas antes de &amp;
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .replace(/&hellip;/g, '...')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^[ \t]+/gm, '')
    .trim();
}

