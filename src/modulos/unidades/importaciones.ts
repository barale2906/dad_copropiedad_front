/** Textos de las cargas de bienes privados y de su reversión. */
import type { RevisionReversion } from '@/api/tipos'

type Estado = 'validada' | 'con_errores' | 'aplicada' | 'revertida'
type Tono = 'exito' | 'aviso' | 'info' | 'neutro'

export const ESTADO_IMPORTACION: Record<Estado, { texto: string; tono: Tono }> = {
  validada: { texto: 'Sin confirmar', tono: 'info' },
  con_errores: { texto: 'Con errores', tono: 'aviso' },
  aplicada: { texto: 'Aplicada', tono: 'exito' },
  revertida: { texto: 'Revertida', tono: 'neutro' },
}

const IMPEDIMENTO: Record<NonNullable<RevisionReversion['impedimento']>, string> = {
  no_aplicada: 'Esta carga no está aplicada: no hay nada que revertir.',
  sin_registro: 'Esta carga se hizo antes de que se pudiera revertir.',
  con_dependencias: 'No se puede revertir porque ya se usa lo que creó:',
}

export function textoImpedimento(impedimento: NonNullable<RevisionReversion['impedimento']>): string {
  return IMPEDIMENTO[impedimento]
}

const CONCEPTO: Partial<Record<string, string>> = {
  cuadro_activado: 'cuadros de coeficientes ya activados',
  personas_con_cuenta: 'personas que ya tienen cuenta de usuario',
  titularidades: 'titulares agregados después de la carga',
  coeficientes_bien_privado: 'coeficientes en otros cuadros',
}

/** «3 reservas», «1 cuadros de coeficientes ya activados»… */
export function textoDependencia({ concepto, cantidad }: RevisionReversion['dependencias'][number]): string {
  return `${cantidad} ${CONCEPTO[concepto] ?? concepto.replaceAll('_', ' ')}`
}
