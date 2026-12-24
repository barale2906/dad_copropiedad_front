/** ¿Es el mismo celular, con o sin indicativo, espacios o guiones? (el backend los compara normalizados). */
export function mismoCelular(a?: string | null, b?: string | null): boolean {
  const digitos = (t?: string | null) => (t ?? '').replace(/\D/g, '').slice(-10)
  return digitos(a) !== '' && digitos(a) === digitos(b)
}
