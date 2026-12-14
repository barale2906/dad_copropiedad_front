/**
 * Alta de empresas y entidad de la plataforma: lo usan la consola y el primer arranque (cuando
 * todavía no hay una entidad de la plataforma desde la cual abrir la consola).
 */
import type { NuevaEntidad } from '@/api/tipos'
import { api, exigir, idempotencia } from './cliente'

/** Alta de una empresa con su primer administrador (nuevo o existente, nunca los dos). */
export function altaEmpresa(datos: NuevaEntidad, clave: string) {
  return exigir(api().POST('/api/v1/plataforma/entidades', { body: datos, headers: idempotencia(clave) }))
}

/** Designa la empresa que opera la plataforma. */
export async function designarPropia(entidadId: string): Promise<void> {
  await exigir(api().PUT('/api/v1/plataforma/entidad-plataforma', { body: { entidad_id: entidadId } }))
}
