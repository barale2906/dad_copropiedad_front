/** Reglas y textos de las asambleas (funciones puras). El backend decide; aquí solo se anticipa y se muestra. */
import type {
  AccionPregunta,
  AccionReunion,
  Asistente,
  BaseComputo,
  CanalVoto,
  CargoEleccion,
  CoincidenciaMesa,
  ConvocatoriaReunion,
  EfectoMora,
  EstadoActa,
  EstadoPoder,
  EstadoPregunta,
  EstadoPunto,
  EstadoReunion,
  Modalidad,
  MotivoSalida,
  NuevaPregunta,
  PasoActa,
  Pregunta,
  ReglaMayoria,
  TipoDocumentoReunion,
  TipoPregunta,
  TipoReunion,
  TipoVoto,
} from '@/api/tipos'
import { comparar, sumar } from '@/formato/decimales'
import { sumarDias } from '@/formato/fechas'

type Tono = 'exito' | 'aviso' | 'peligro' | 'info' | 'neutro'

export const ESTADO_REUNION: Record<EstadoReunion, { texto: string; tono: Tono }> = {
  borrador: { texto: 'En preparación', tono: 'neutro' },
  convocada: { texto: 'Convocada', tono: 'info' },
  en_registro: { texto: 'Registro abierto', tono: 'aviso' },
  instalada: { texto: 'Instalada', tono: 'exito' },
  suspendida: { texto: 'Suspendida', tono: 'aviso' },
  cerrada: { texto: 'Cerrada', tono: 'neutro' },
  cancelada: { texto: 'Cancelada', tono: 'neutro' },
}

export const TIPO_REUNION: Record<TipoReunion, string> = { ordinaria: 'Ordinaria', extraordinaria: 'Extraordinaria' }

export const MODALIDAD: Record<Modalidad, string> = { presencial: 'Presencial', virtual: 'Virtual', mixta: 'Mixta', escrita: 'Consulta por escrito' }

export const CONVOCATORIA: Record<ConvocatoriaReunion, string> = {
  primera: 'Primera convocatoria',
  segunda: 'Segunda convocatoria',
  derecho_propio: 'Por derecho propio',
}

export const BASE_COMPUTO: Record<BaseComputo, string> = { coeficiente: 'Por coeficiente', unidades: 'Por unidades (un voto por bien)' }

export const EFECTO_MORA: Record<EfectoMora, string> = {
  informativo: 'Solo se informa (votan y cuentan para el quórum)',
  sin_voto: 'No votan (sí cuentan para el quórum)',
  sin_voto_ni_quorum: 'No votan ni cuentan para el quórum',
}

export const ESTADO_PUNTO: Record<EstadoPunto, { texto: string; tono: Tono }> = {
  pendiente: { texto: 'Pendiente', tono: 'neutro' },
  en_curso: { texto: 'En curso', tono: 'info' },
  terminado: { texto: 'Terminado', tono: 'exito' },
  aplazado: { texto: 'Aplazado', tono: 'aviso' },
}

export const TIPO_DOCUMENTO: Record<TipoDocumentoReunion, string> = {
  estados_financieros: 'Estados financieros',
  presupuesto: 'Presupuesto',
  informe: 'Informe',
  reglamento: 'Reglamento',
  otro: 'Otro',
}

export const ESTADO_PODER: Record<EstadoPoder, { texto: string; tono: Tono }> = {
  pendiente: { texto: 'Por revisar', tono: 'aviso' },
  verificado: { texto: 'Verificado', tono: 'exito' },
  rechazado: { texto: 'Rechazado', tono: 'peligro' },
  revocado: { texto: 'Revocado', tono: 'neutro' },
}

export const MOTIVO_SALIDA: Record<MotivoSalida, string> = {
  se_retiro: 'Se retiró',
  delego_poder: 'Delegó su poder',
  problema_tecnico: 'Problema técnico',
  otro: 'Otro motivo',
}

export const ACCION_REUNION: Record<AccionReunion, string> = {
  abrir_registro: 'Abrir el registro',
  cerrar_registro: 'Cerrar el registro',
  reabrir_registro: 'Reabrir el registro',
  instalar: 'Instalar la asamblea',
  suspender: 'Suspender',
  reanudar: 'Reanudar',
  cerrar: 'Cerrar la asamblea',
  cancelar: 'Cancelar la reunión',
}

export interface QuienConduce {
  convocar: boolean
  conducir: boolean
}

/**
 * Botones de la reunión según su estado (el diagrama del backend: borrador → convocada →
 * en_registro → instalada ⇄ suspendida → cerrada; cancelar antes de instalar).
 */
export function accionesReunion(estado: EstadoReunion, q: QuienConduce): AccionReunion[] {
  const r: AccionReunion[] = []
  if (estado === 'convocada' && q.conducir) r.push('abrir_registro')
  if (estado === 'en_registro' && q.conducir) r.push('instalar')
  if (estado === 'instalada' && q.conducir) r.push('suspender', 'cerrar')
  if (estado === 'suspendida' && q.conducir) r.push('reanudar', 'cerrar')
  if ((estado === 'borrador' || estado === 'convocada' || estado === 'en_registro') && q.convocar) r.push('cancelar')
  return r
}

/** ¿Se puede todavía editar la preparación? Tras convocar, el padrón y los datos de base quedan fijos. */
export const preparable = (e: EstadoReunion) => e === 'borrador'

/** Mesa de registro abierta: se registran asistentes desde que se abre el registro hasta el cierre. */
export const mesaAbierta = (e: EstadoReunion) => e === 'en_registro' || e === 'instalada' || e === 'suspendida'

/** Antelación legal (art. 39): 15 días en ordinarias. Es informativa: no impide convocar. */
export const ANTELACION_ORDINARIA_DIAS = 15

/** ¿Convocar hoy cumple la antelación legal? Fechas `YYYY-MM-DD` en la zona de la entidad. */
export function antelacionSuficiente(tipo: TipoReunion, hoy: string, fechaReunion: string): boolean {
  return tipo === 'ordinaria' ? fechaReunion >= sumarDias(hoy, ANTELACION_ORDINARIA_DIAS) : fechaReunion >= hoy
}

/**
 * Umbral de quórum para mostrar en el medidor (art. 45: más de la mitad en primera
 * convocatoria; en segunda o por derecho propio decide cualquier número). Lo decide el backend.
 */
export const umbralQuorum = (c: ConvocatoriaReunion): string | null => (c === 'primera' ? '50' : null)

/** Porcentaje de unidades presentes con un decimal, para el medidor. */
export function porcentajeUnidades(presentes: number, total: number): string {
  if (!total) return '0'
  return ((presentes / total) * 100).toFixed(1)
}

/** ¿El coeficiente presente supera el umbral? Solo para resaltar; la instalación la valida el backend. */
export const superaUmbral = (porcentaje: string, umbral: string | null) => umbral === null || comparar(porcentaje, umbral) > 0

/**
 * Bienes que se registran juntos al tocar una coincidencia: el bien buscado y los demás del
 * mismo representante que aún no están en ningún asistente.
 */
export function bienesDelRepresentante(c: CoincidenciaMesa, conocidas: CoincidenciaMesa[] = []): string[] {
  const ocupados = new Set(conocidas.filter((x) => x.asistente_actual).map((x) => x.bien_privado_id))
  return [...new Set([c.bien_privado_id, ...c.otros_bienes])].filter((b) => !ocupados.has(b))
}

/** Coeficiente total que representa un asistente (suma decimal exacta de sus bienes). */
export const coeficienteDe = (a: Pick<Asistente, 'bienes'>): string => sumar('0', ...a.bienes.map((b) => b.coeficiente))

/**
 * Estado de una constancia de envío. En WhatsApp el acuse de Meta manda sobre el estado del
 * envío. El correo no tiene acuse de lectura: queda «Enviado» y pasa a «Recibido» cuando la
 * persona confirma con el enlace de su correo (`recibido_en`).
 */
export function estadoConstancia(c: { estado_envio: string; acuse?: string | null; recibido_en?: string | null }): { texto: string; tono: Tono } {
  if (c.recibido_en) return { texto: 'Recibido', tono: 'exito' }
  const acuse: Record<string, { texto: string; tono: Tono }> = {
    read: { texto: 'Leído', tono: 'exito' },
    delivered: { texto: 'Entregado', tono: 'exito' },
    sent: { texto: 'Enviado', tono: 'info' },
    failed: { texto: 'No llegó', tono: 'peligro' },
  }
  const envio: Record<string, { texto: string; tono: Tono }> = {
    pendiente: { texto: 'En cola', tono: 'neutro' },
    enviado: { texto: 'Enviado', tono: 'info' },
    fallido: { texto: 'No se pudo enviar', tono: 'peligro' },
  }
  return (c.acuse ? acuse[c.acuse] : undefined) ?? envio[c.estado_envio] ?? { texto: c.estado_envio, tono: 'neutro' }
}

/** ¿La persona confirmó la convocatoria? WhatsApp entregado o leído, o correo con su enlace confirmado. */
export const constanciaEntregada = (c: { acuse?: string | null; recibido_en?: string | null }) =>
  !!c.recibido_en || c.acuse === 'delivered' || c.acuse === 'read'

/** «T1-101, T1-102 (poder), T2-302 (mora)»: los bienes que representa un asistente. */
export const resumenBienes = (a: Pick<Asistente, 'bienes'>) =>
  a.bienes.map((b) => `${b.codigo}${b.calidad === 'apoderado' ? ' (poder)' : ''}${b.moroso ? ' (mora)' : ''}`).join(', ')

// Preguntas y votación --------------------------------------------------------------------

export const ESTADO_PREGUNTA: Record<EstadoPregunta, { texto: string; tono: Tono }> = {
  borrador: { texto: 'En borrador', tono: 'neutro' },
  abierta: { texto: 'Votación abierta', tono: 'info' },
  cerrada: { texto: 'Cerrada', tono: 'exito' },
  anulada: { texto: 'Anulada', tono: 'neutro' },
}

export const TIPO_PREGUNTA: Record<TipoPregunta, string> = {
  si_no: 'Sí o no',
  seleccion_unica: 'Una opción',
  seleccion_multiple: 'Varias opciones',
  eleccion: 'Elección por planchas',
}

export const TIPO_VOTO: Record<TipoVoto, string> = {
  nominal: 'Nominal (el acta dice qué votó cada bien)',
  reservado: 'Reservado (solo se publican los totales)',
}

export const CARGO_ELECCION: Record<CargoEleccion, string> = {
  presidente_asamblea: 'Presidente de la asamblea',
  secretario_asamblea: 'Secretario de la asamblea',
  comision_verificadora: 'Comisión verificadora del acta',
  consejero: 'Consejo de administración',
  revisor_fiscal: 'Revisor fiscal',
  comite_convivencia: 'Comité de convivencia',
}

/** Cargos cuya elección crea roles en la copropiedad (los de la asamblea solo quedan en el acta). */
export const CARGOS_CON_ROL: readonly CargoEleccion[] = ['consejero', 'revisor_fiscal', 'comite_convivencia']

/** Estado del WhatsApp del asistente para la mesa: confirmado, o el último acuse de la plantilla enviada. */
export function estadoWhatsapp(a: Pick<Asistente, 'telefono' | 'whatsapp_confirmado' | 'entrega_confirmacion'>): string {
  if (a.whatsapp_confirmado) return 'WhatsApp confirmado'
  if (!a.telefono) return 'sin celular'
  if (a.entrega_confirmacion === 'failed') return 'WhatsApp no le llegó'
  if (a.entrega_confirmacion === 'delivered' || a.entrega_confirmacion === 'read') return 'WhatsApp entregado, falta que confirme'
  return 'WhatsApp sin confirmar'
}

/**
 * Mensaje al abrir una votación. El backend envía la pregunta por WhatsApp solo a los presentes
 * que ya confirmaron ese canal (botón «Confirmar» o un mensaje suyo); los demás votan en la sala.
 */
export function avisoAlAbrir(asistentes: Pick<Asistente, 'presente' | 'whatsapp_confirmado'>[]): string {
  const presentes = asistentes.filter((a) => a.presente)
  const conWhatsapp = presentes.filter((a) => a.whatsapp_confirmado).length
  if (conWhatsapp === 0) return 'Votación abierta. Ningún presente ha confirmado WhatsApp: los votos se registran en la sala o con la papeleta.'
  return `Votación abierta. Confirmaron WhatsApp ${conWhatsapp} de ${presentes.length} presentes: los demás votan en la sala o con la papeleta.`
}

export const CANAL_VOTO: Record<CanalVoto, string> = { web: 'Papeleta web', whatsapp: 'WhatsApp', presencial: 'Mesa', rotulo: 'Rótulo' }

export const ACCION_PREGUNTA: Record<AccionPregunta, string> = { abrir: 'Abrir la votación', cerrar: 'Cerrar la votación', anular: 'Anular' }

export type MayoriaElegible = 'simple' | 'calificada_70' | 'personalizada'

export const MAYORIA: Record<MayoriaElegible, string> = {
  simple: 'Mayoría simple de los presentes (art. 45)',
  calificada_70: 'Calificada: 70 % de la copropiedad (art. 46)',
  personalizada: 'Umbral del reglamento',
}

/** «Mayoría simple…» o «60 % de los presentes» para una regla del contrato. */
export function textoRegla(r: ReglaMayoria): string {
  if (r.regla === 'personalizada') return `${r.porcentaje ?? '?'} % ${r.sobre === 'total' ? 'de la copropiedad' : 'de los presentes'}`
  return MAYORIA[r.regla as MayoriaElegible] ?? r.regla
}

export type AccionSobrePregunta = AccionPregunta | 'editar' | 'eliminar'

/**
 * Botones de una pregunta (backend: borrador → abierta → cerrada; anular desde borrador o
 * abierta). Se edita en borrador mientras la reunión no termine; se abre con la asamblea instalada.
 */
export function accionesPregunta(
  p: Pick<Pregunta, 'estado'>,
  reunion: EstadoReunion,
  q: QuienConduce,
): AccionSobrePregunta[] {
  const r: AccionSobrePregunta[] = []
  const viva = reunion !== 'cerrada' && reunion !== 'cancelada'
  if (p.estado === 'borrador' && viva && (q.convocar || q.conducir)) r.push('editar', 'eliminar')
  if (p.estado === 'borrador' && reunion === 'instalada' && q.conducir) r.push('abrir')
  if (p.estado === 'abierta' && q.conducir) r.push('cerrar', 'anular')
  return r
}

/** Máximo de opciones que se eligen al votar (1 salvo selección múltiple). */
export const maximoSelecciones = (p: Pick<Pregunta, 'tipo' | 'max_selecciones'>) =>
  p.tipo === 'seleccion_multiple' ? Math.max(1, p.max_selecciones) : 1

/** ¿La selección del voto es válida? Devuelve el problema en palabras o `null`. */
export function problemaSeleccion(p: Pick<Pregunta, 'tipo' | 'max_selecciones' | 'opciones'>, elegidas: string[]): string | null {
  if (!elegidas.length) return 'Elija una opción.'
  const max = maximoSelecciones(p)
  if (elegidas.length > max) return `Elija como máximo ${max} opciones.`
  const blanco = p.opciones.find((o) => o.en_blanco)
  if (blanco && elegidas.length > 1 && elegidas.includes(blanco.id)) return 'El voto en blanco va solo.'
  return null
}

export interface OpcionBorrador {
  texto: string
  /** `nombre` vacío: integrante ya guardado (el contrato solo devuelve su id). */
  candidatos: { id: string; nombre: string }[]
}

export const opcionVacia = (): OpcionBorrador => ({ texto: '', candidatos: [] })

/** Borrador de una pregunta para el formulario (lo que se edita antes de enviarla). */
export interface BorradorPregunta {
  enunciado: string
  tipo: TipoPregunta
  tipo_voto: TipoVoto
  base: BaseComputo | ''
  mayoria: MayoriaElegible
  umbral: string
  sobre: 'presentes' | 'total'
  /** En elecciones, cada opción es una plancha o candidato con sus integrantes (personas de la PH). */
  opciones: OpcionBorrador[]
  con_abstencion: boolean
  max_selecciones: number
  cupos: number
  cargo: CargoEleccion | ''
  con_blanco: boolean
  punto_id: string
  temporizador: string
}

export function borradorVacio(): BorradorPregunta {
  return {
    enunciado: '', tipo: 'si_no', tipo_voto: 'nominal', base: '', mayoria: 'simple', umbral: '', sobre: 'presentes',
    opciones: [opcionVacia(), opcionVacia()], con_abstencion: true, max_selecciones: 2, cupos: 1, cargo: '', con_blanco: true, punto_id: '', temporizador: '',
  }
}

/** Lleva una pregunta del backend al formulario. */
export function borradorDe(p: Pregunta): BorradorPregunta {
  const opciones = p.opciones.filter((o) => !o.en_blanco).sort((a, b) => a.orden - b.orden).map((o) => ({ texto: o.texto, candidatos: o.candidatos.map((id) => ({ id, nombre: '' })) }))
  return {
    enunciado: p.enunciado, tipo: p.tipo, tipo_voto: p.tipo_voto, base: p.base_computo,
    mayoria: (p.regla_mayoria.regla as MayoriaElegible) ?? 'simple', umbral: p.regla_mayoria.porcentaje ?? '',
    sobre: p.regla_mayoria.sobre === 'total' ? 'total' : 'presentes',
    opciones: p.tipo === 'si_no' ? [opcionVacia(), opcionVacia()] : opciones, con_abstencion: p.tipo === 'si_no' ? p.opciones.length > 2 : true,
    max_selecciones: Math.max(2, p.max_selecciones), cupos: p.cupos ?? 1, cargo: p.cargo ?? '',
    con_blanco: p.opciones.some((o) => o.en_blanco), punto_id: p.punto_id ?? '',
    temporizador: p.temporizador_segundos == null ? '' : String(p.temporizador_segundos),
  }
}

/**
 * Valida el formulario con las reglas del backend (`validar_definicion`) y arma la petición.
 * Devuelve el problema en palabras o la petición lista.
 */
export function peticionPregunta(b: BorradorPregunta): { error: string } | { datos: NuevaPregunta } {
  const enunciado = b.enunciado.trim()
  if (!enunciado) return { error: 'Escriba la pregunta.' }
  const opciones = b.opciones.map((o) => ({ ...o, texto: o.texto.trim() })).filter((o) => o.texto)
  if (b.tipo !== 'si_no') {
    if (opciones.length < (b.tipo === 'eleccion' ? 1 : 2)) return { error: b.tipo === 'eleccion' ? 'Agregue al menos una plancha o candidato.' : 'Escriba al menos dos opciones.' }
    if (new Set(opciones.map((o) => o.texto.toLowerCase())).size !== opciones.length) return { error: 'Las opciones no pueden repetirse.' }
  }
  if (b.tipo === 'seleccion_multiple' && (b.max_selecciones < 2 || b.max_selecciones > opciones.length)) {
    return { error: `En selección múltiple se eligen de 2 a ${opciones.length} opciones.` }
  }
  if (b.tipo === 'eleccion' && b.cupos < 1) return { error: 'Indique cuántos cupos se eligen.' }
  if (b.mayoria === 'personalizada' && !/^\d{1,3}(\.\d+)?$/.test(b.umbral.trim())) return { error: 'Escriba el umbral del reglamento (por ejemplo, 60).' }
  if (b.mayoria === 'personalizada' && (comparar(b.umbral.trim(), '0') <= 0 || comparar(b.umbral.trim(), '100') > 0)) return { error: 'El umbral va de más de 0 a 100 %.' }
  const temporizador = b.temporizador.trim()
  if (temporizador && !/^\d+$/.test(temporizador)) return { error: 'El temporizador va en segundos enteros (0 = sin temporizador).' }
  const eleccion = b.tipo === 'eleccion'
  return {
    datos: {
      enunciado,
      tipo: b.tipo,
      tipo_voto: b.tipo_voto,
      base_computo: b.base || null,
      regla_mayoria: eleccion ? null : b.mayoria === 'personalizada' ? { regla: 'personalizada', porcentaje: b.umbral.trim(), sobre: b.sobre } : { regla: b.mayoria },
      max_selecciones: b.tipo === 'seleccion_multiple' ? b.max_selecciones : null,
      cupos: eleccion ? b.cupos : null,
      cargo: eleccion && b.cargo ? b.cargo : null,
      opciones: b.tipo === 'si_no' ? undefined : [...opciones.map((o) => ({ texto: o.texto, candidatos: eleccion ? o.candidatos.map((c) => c.id) : undefined })), ...(eleccion && b.con_blanco ? [{ texto: 'Voto en blanco', en_blanco: true }] : [])],
      con_abstencion: b.tipo === 'si_no' ? b.con_abstencion : undefined,
      punto_id: b.punto_id || null,
      temporizador_segundos: temporizador ? Number(temporizador) : null,
    },
  }
}

// Acta ---------------------------------------------------------------------------------------

export const ESTADO_ACTA: Record<EstadoActa, { texto: string; tono: Tono }> = {
  pendiente: { texto: 'Por generar', tono: 'neutro' },
  generada: { texto: 'Generada', tono: 'info' },
  aprobada: { texto: 'Aprobada', tono: 'exito' },
  publicada: { texto: 'Publicada', tono: 'exito' },
}

export type PasoDelActa = 'generar' | PasoActa

/**
 * Qué sigue con el acta (Ley 675, art. 47): generar el PDF (y regenerarlo mientras no se
 * apruebe) → subir el escaneo firmado → aprobar (comisión verificadora) → publicar.
 */
export function pasosActa(r: { estado: EstadoReunion; acta_estado: EstadoActa; acta_firmada_archivo_id?: string | null }): PasoDelActa[] {
  if (r.estado !== 'cerrada') return []
  if (r.acta_estado === 'pendiente') return ['generar']
  if (r.acta_estado === 'generada') return r.acta_firmada_archivo_id ? ['aprobar', 'firmada', 'generar'] : ['firmada', 'generar']
  if (r.acta_estado === 'aprobada') return ['publicar']
  return []
}

// Listado y pasos de cada asamblea -----------------------------------------------------------

export type GrupoDeReunion = 'en_curso' | 'proximas' | 'pasadas'

export const GRUPO_REUNION: Record<GrupoDeReunion, string> = { en_curso: 'En curso', proximas: 'Próximas', pasadas: 'Anteriores' }

export function grupoReunion(estado: EstadoReunion): GrupoDeReunion {
  if (mesaAbierta(estado)) return 'en_curso'
  return estado === 'borrador' || estado === 'convocada' ? 'proximas' : 'pasadas'
}

export type IdPaso =
  | 'preparar'
  | 'convocatoria'
  | 'planilla'
  | 'iniciar'
  | 'mesa'
  | 'tablero'
  | 'orden'
  | 'votaciones'
  | 'voto-presencial'
  | 'proyeccion'
  | 'resultados'
  | 'acta'
  | 'reportes'
  | 'cancelar'

export interface PermisosReunion extends QuienConduce {
  ver: boolean
  registrar: boolean
  votar: boolean
}

export interface PasoReunion {
  id: IdPaso
  etiqueta: string
  /** El paso que sigue en el flujo de la asamblea. */
  siguiente: boolean
}

/**
 * Lo que se puede hacer con una asamblea según su estado y los permisos, en el orden del flujo:
 * preparar → convocar → planilla de firmas → iniciar → mesa → tablero, orden del día y
 * votaciones → resultados, acta y reportes.
 */
export function pasosReunion(r: { estado: EstadoReunion; modalidad: Modalidad }, q: PermisosReunion): PasoReunion[] {
  const e = r.estado
  const escrita = r.modalidad === 'escrita'
  const sesion = e === 'instalada' || e === 'suspendida'
  const abierta = mesaAbierta(e)
  const conducir = q.conducir || q.ver
  const todos: [IdPaso, string, boolean][] = [
    ['preparar', 'Preparar y convocar', e === 'borrador' && q.convocar],
    ['convocatoria', 'Convocatoria y reenvío', e !== 'borrador' && e !== 'cancelada' && q.convocar],
    ['planilla', 'Planilla de firmas', !escrita && (e === 'convocada' || abierta) && q.registrar],
    ['iniciar', 'Iniciar la asamblea', !escrita && e === 'convocada' && q.conducir],
    ['mesa', 'Mesa de registro', abierta && q.registrar],
    ['tablero', 'Tablero en vivo', abierta && conducir],
    ['orden', 'Orden del día', sesion && conducir],
    ['votaciones', 'Votaciones', sesion && conducir],
    ['voto-presencial', 'Voto presencial', sesion && q.votar],
    ['proyeccion', 'Proyectar en sala', abierta && q.ver],
    ['resultados', 'Resultados', (sesion || e === 'cerrada') && q.ver],
    ['acta', 'Acta', e === 'cerrada' && q.ver],
    ['reportes', 'Reportes', (abierta || e === 'cerrada') && q.ver],
    ['cancelar', 'Cancelar la reunión', (e === 'borrador' || e === 'convocada' || e === 'en_registro') && q.convocar],
  ]
  const siguiente: Partial<Record<EstadoReunion, IdPaso>> = {
    borrador: 'preparar',
    convocada: escrita ? 'convocatoria' : 'iniciar',
    en_registro: 'mesa',
    instalada: 'tablero',
    suspendida: 'tablero',
    cerrada: 'acta',
  }
  return todos.filter(([, , visible]) => visible).map(([id, etiqueta]) => ({ id, etiqueta, siguiente: siguiente[e] === id }))
}

/** Límites de la hoja de rótulos (los mismos del backend). */
export const MAX_ROTULOS = 1000
export const MAX_COPIAS_ROTULO = 20
export const MAX_ETIQUETAS = 5000
export const MAX_ROTULOS_POR_FILA = 6

/**
 * Ejemplares sugeridos de cada rótulo: uno por pregunta, para que cada persona entregue un
 * ejemplar al votar cada una en papel. Sin preguntas aún, uno.
 */
export const copiasSugeridas = (preguntas: number): number => Math.min(Math.max(preguntas, 1), MAX_COPIAS_ROTULO)

/** Qué corregir antes de pedir los rótulos (`null` si el paquete es válido). */
export function problemaRotulos(p: { desde: number; cantidad: number; copias: number; porFila: number }): string | null {
  if (!Number.isInteger(p.desde) || p.desde < 0) return 'El número inicial debe ser un entero desde 0.'
  if (!Number.isInteger(p.cantidad) || p.cantidad < 1 || p.cantidad > MAX_ROTULOS) return `La cantidad va de 1 a ${MAX_ROTULOS}.`
  if (!Number.isInteger(p.copias) || p.copias < 1 || p.copias > MAX_COPIAS_ROTULO) return `Los ejemplares de cada rótulo van de 1 a ${MAX_COPIAS_ROTULO}.`
  if (!Number.isInteger(p.porFila) || p.porFila < 1 || p.porFila > MAX_ROTULOS_POR_FILA) return `Los rótulos por línea van de 1 a ${MAX_ROTULOS_POR_FILA}.`
  if (p.cantidad * p.copias > MAX_ETIQUETAS) return `Son más de ${MAX_ETIQUETAS} rótulos (${p.cantidad} × ${p.copias}): imprima por partes.`
  return null
}

/** Videos de la proyección: los mismos límites del backend (`MAX_VIDEOS_PROYECCION` y 24 MB). */
export const MAX_VIDEOS = 5
export const MAX_VIDEO_MB = 24

/** Tamaño de un video para mostrar: MB con un decimal (o KB si es muy pequeño). */
export const tamanoVideo = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)

/**
 * Problema del celular que se digita en la mesa, o `null` si sirve. Vacío sirve (hay quien no tiene) y el
 * que ya estaba en el censo se acepta tal cual. Sin indicativo debe ser un celular colombiano; uno de otro
 * país se escribe con `+`: así un dígito de más o de menos no se guarda como si fuera un número extranjero.
 */
export function problemaCelular(valor: string, delCenso?: string | null): string | null {
  const v = valor.trim()
  if (!v || v === delCenso?.trim()) return null
  const digitos = v.replace(/[\s()+-]/g, '')
  const colombiano = /^(57)?3\d{9}$/.test(digitos)
  const extranjero = v.startsWith('+') && /^(?!57)[1-9]\d{7,14}$/.test(digitos)
  return colombiano || extranjero ? null : 'Escriba un celular de 10 dígitos (3001234567) o, si es de otro país, con + e indicativo.'
}
