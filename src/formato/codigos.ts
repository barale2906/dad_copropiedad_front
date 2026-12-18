/**
 * Orden natural de los códigos de los bienes («T1-1101» … «T1-1908» antes de «T1-11001») y de
 * cualquier código con números: los tramos numéricos se comparan como números y las letras van
 * antes que los números (A, B, C … 1, 2, 3 …). Es la misma regla que usa el backend (función SQL
 * `clave_natural`), así una lista ordenada aquí y una que llega ordenada de la API coinciden.
 *
 * `localeCompare(…, { numeric: true })` no sirve: pone los números antes que las letras.
 */

/** Dígitos con que se rellena cada tramo numérico (igual que el backend). */
const ANCHO_NUMERO = 20

/** Clave de ordenamiento: comparar dos claves como texto da el orden natural. */
export function claveCodigo(codigo: string): string {
  const base = codigo.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  return (base.match(/\d+|\D+/g) ?? []).map((tramo) => (/^\d/.test(tramo) ? `~${tramo.replace(/^0+/, '').padStart(ANCHO_NUMERO, '0')}` : tramo)).join('')
}

/** Comparador para `Array.sort`: `lista.sort((a, b) => compararCodigos(a.codigo, b.codigo))`. */
export function compararCodigos(a: string, b: string): number {
  const x = claveCodigo(a)
  const y = claveCodigo(b)
  return x < y ? -1 : x > y ? 1 : 0
}
