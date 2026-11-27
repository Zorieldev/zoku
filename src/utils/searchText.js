/**
 * Normaliza texto para búsquedas locales.
 *
 * Unifica el criterio de toda la app: sin acentos, en minúsculas y sin
 * espacios en los extremos, de modo que "ACCION" encuentre "Acción" y
 * "pokemon" encuentre "Pokémon".
 */
export function normalizeSearchText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}
