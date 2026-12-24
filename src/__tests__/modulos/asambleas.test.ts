import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CoincidenciaMesa } from '@/api/tipos'
import { limpiar } from '@/api/tokens'
import { bienesDemo } from '@/mocks/unidades'
import * as a from '@/modulos/asambleas/api'
import {
  accionesReunion,
  antelacionSuficiente,
  bienesDelRepresentante,
  coeficienteDe,
  constanciaEntregada,
  copiasSugeridas,
  estadoConstancia,
  mesaAbierta,
  grupoReunion,
  pasosReunion,
  porcentajeUnidades,
  problemaCelular,
  problemaRotulos,
  preparable,
  resumenBienes,
  superaUmbral,
  umbralQuorum,
} from '@/modulos/asambleas/reglas'
import { useEntidad } from '@/stores/entidad'
import { useSesion } from '@/stores/sesion'
import { prepararConDemo } from '../ayudantes'

const PH = '01930000-0000-7000-8000-000000000001'
const vid = (n: number) => `01930000-0000-7000-8000-${String(n).padStart(12, '0')}`

describe('reglas de las asambleas', () => {
  const todo = { convocar: true, conducir: true }
  it('ofrece las acciones del diagrama de estados', () => {
    expect(accionesReunion('borrador', todo)).toEqual(['cancelar'])
    expect(accionesReunion('convocada', todo)).toEqual(['abrir_registro', 'cancelar'])
    expect(accionesReunion('en_registro', todo)).toEqual(['instalar', 'cancelar'])
    expect(accionesReunion('instalada', todo)).toEqual(['suspender', 'cerrar'])
    expect(accionesReunion('suspendida', todo)).toEqual(['reanudar', 'cerrar'])
    expect(accionesReunion('cerrada', todo)).toEqual([])
    expect(accionesReunion('en_registro', { convocar: false, conducir: false })).toEqual([])
    expect(accionesReunion('convocada', { convocar: true, conducir: false })).toEqual(['cancelar'])
  })

  it('solo se prepara en borrador; la mesa abre desde el registro hasta el cierre', () => {
    expect(preparable('borrador')).toBe(true)
    expect(preparable('convocada')).toBe(false)
    expect(mesaAbierta('en_registro')).toBe(true)
    expect(mesaAbierta('suspendida')).toBe(true)
    expect(mesaAbierta('convocada')).toBe(false)
  })

  it('cada asamblea ofrece solo los pasos de su estado, con el siguiente resaltado', () => {
    const todo = { ver: true, convocar: true, registrar: true, conducir: true, votar: true }
    const pasos = (estado: Parameters<typeof pasosReunion>[0]['estado'], q = todo) =>
      pasosReunion({ estado, modalidad: 'presencial' }, q)
    const ids = (estado: Parameters<typeof pasosReunion>[0]['estado']) => pasos(estado).map((p) => p.id)

    expect(ids('borrador')).toEqual(['preparar', 'cancelar'])
    expect(ids('convocada')).toEqual(['convocatoria', 'planilla', 'iniciar', 'cancelar'])
    expect(ids('en_registro')).toEqual(['convocatoria', 'planilla', 'mesa', 'tablero', 'proyeccion', 'reportes', 'cancelar'])
    expect(ids('instalada')).toEqual(['convocatoria', 'planilla', 'mesa', 'tablero', 'orden', 'votaciones', 'voto-presencial', 'proyeccion', 'resultados', 'reportes'])
    expect(ids('cerrada')).toEqual(['convocatoria', 'resultados', 'acta', 'reportes'])
    expect(ids('cancelada')).toEqual([])
    expect(pasos('convocada').filter((p) => p.siguiente).map((p) => p.id)).toEqual(['iniciar'])
    // Sin permisos de gestión solo queda consultar.
    const lector = { ver: true, convocar: false, registrar: false, conducir: false, votar: false }
    expect(pasos('cerrada', lector).map((p) => p.id)).toEqual(['resultados', 'acta', 'reportes'])
    // La consulta por escrito no tiene sala.
    expect(pasosReunion({ estado: 'convocada', modalidad: 'escrita' }, todo).map((p) => p.id)).toEqual(['convocatoria', 'cancelar'])
    expect([grupoReunion('suspendida'), grupoReunion('convocada'), grupoReunion('cancelada')]).toEqual(['en_curso', 'proximas', 'pasadas'])
  })

  it('las ordinarias piden 15 días de antelación (art. 39), como aviso', () => {
    expect(antelacionSuficiente('ordinaria', '2026-11-17', '2026-12-02')).toBe(true)
    expect(antelacionSuficiente('ordinaria', '2026-11-17', '2026-12-01')).toBe(false)
    expect(antelacionSuficiente('extraordinaria', '2026-11-17', '2026-11-18')).toBe(true)
    expect(antelacionSuficiente('extraordinaria', '2026-11-17', '2026-11-16')).toBe(false)
  })

  it('umbral de quórum: más de la mitad solo en primera convocatoria (art. 45)', () => {
    expect(umbralQuorum('primera')).toBe('50')
    expect(umbralQuorum('segunda')).toBeNull()
    expect(umbralQuorum('derecho_propio')).toBeNull()
    expect(superaUmbral('50.00', '50')).toBe(false)
    expect(superaUmbral('50.01', '50')).toBe(true)
    expect(superaUmbral('10', null)).toBe(true)
    expect(porcentajeUnidades(22, 40)).toBe('55.0')
    expect(porcentajeUnidades(0, 0)).toBe('0')
  })

  it('el representante se registra con sus bienes libres, sin repetir', () => {
    const c = (b: string, otros: string[], ocupado: string | null = null) => ({ bien_privado_id: b, otros_bienes: otros, asistente_actual: ocupado }) as CoincidenciaMesa
    expect(bienesDelRepresentante(c('a', ['b', 'a', 'c']))).toEqual(['a', 'b', 'c'])
    expect(bienesDelRepresentante(c('a', ['b', 'c']), [c('b', [], 'x')])).toEqual(['a', 'c'])
  })

  it('suma coeficientes con decimales exactos y resume los bienes', () => {
    const asis = { bienes: [
      { bien_privado_id: '1', codigo: 'T1-101', coeficiente: '0.01234567', calidad: 'propietario', moroso: false },
      { bien_privado_id: '2', codigo: 'T1-102', coeficiente: '0.02000001', calidad: 'apoderado', moroso: true },
    ] } as Parameters<typeof coeficienteDe>[0]
    expect(coeficienteDe(asis)).toBe('0.03234568')
    expect(coeficienteDe({ bienes: [] })).toBe('0')
    expect(resumenBienes(asis)).toBe('T1-101, T1-102 (poder) (mora)')
  })

  it('el acuse de WhatsApp manda sobre el estado del envío', () => {
    expect(estadoConstancia({ estado_envio: 'enviado', acuse: 'read' })).toEqual({ texto: 'Leído', tono: 'exito' })
    expect(estadoConstancia({ estado_envio: 'enviado', acuse: 'failed' }).tono).toBe('peligro')
    expect(estadoConstancia({ estado_envio: 'fallido' }).texto).toBe('No se pudo enviar')
    expect(estadoConstancia({ estado_envio: 'raro' }).texto).toBe('raro')
    expect(constanciaEntregada({ acuse: 'delivered' })).toBe(true)
    expect(constanciaEntregada({ acuse: 'sent' })).toBe(false)
  })

  it('el correo no tiene acuse: queda «Enviado» hasta que la persona confirma con su enlace', () => {
    expect(estadoConstancia({ estado_envio: 'enviado' })).toEqual({ texto: 'Enviado', tono: 'info' })
    expect(estadoConstancia({ estado_envio: 'enviado', recibido_en: '2027-02-01T10:00:00Z' })).toEqual({ texto: 'Recibido', tono: 'exito' })
    expect(estadoConstancia({ estado_envio: 'pendiente' }).texto).toBe('En cola')
    expect(constanciaEntregada({ recibido_en: '2027-02-01T10:00:00Z' })).toBe(true)
    expect(constanciaEntregada({})).toBe(false)
  })
})

describe('asambleas contra el demo', { timeout: 25_000 }, () => {
  beforeEach(async () => {
    limpiar(false)
    prepararConDemo()
    await useSesion().iniciar('uno', 'x')
    await useEntidad().entrar(PH)
  })

  it('convoca con poca antelación (una extraordinaria nace sin orden del día); solo exige orden del día y una fecha que no haya pasado', async () => {
    const pronto = new Date(Date.now() + 5 * 86_400_000).toISOString()
    const r = await a.crearReunion(PH, { titulo: 'Extraordinaria 2028', tipo: 'extraordinaria', modalidad: 'presencial', fecha_programada: pronto }, 'k1')
    await expect(a.convocar(PH, r.id, { whatsapp: true, correo: true })).rejects.toMatchObject({ estado: 422 })
    const p = await a.crearPunto(PH, r.id, 1, 'Quórum', null)
    await expect(a.crearPunto(PH, r.id, 1, 'Repetido', null)).rejects.toMatchObject({ estado: 409 })
    const ayer = new Date(Date.now() - 2 * 86_400_000).toISOString()
    await a.editarReunion(PH, r.id, { datos: { titulo: 'Extraordinaria 2028', tipo: 'extraordinaria', modalidad: 'presencial', fecha_programada: ayer } })
    await expect(a.convocar(PH, r.id, { whatsapp: true, correo: true })).rejects.toMatchObject({ estado: 422 })
    await expect(a.reenviarConvocatoria(PH, r.id, { whatsapp: true, correo: true })).rejects.toMatchObject({ estado: 409 })
    await expect(a.descargarPlanillaFirmas(PH, r.id)).rejects.toMatchObject({ estado: 409 })
    const lejos = pronto
    await a.editarReunion(PH, r.id, { datos: { titulo: 'Extraordinaria 2028', tipo: 'extraordinaria', modalidad: 'presencial', fecha_programada: lejos } })
    expect((await a.editarPunto(PH, r.id, { ...p, titulo: 'Verificación del quórum' })).titulo).toBe('Verificación del quórum')
    const c = await a.convocar(PH, r.id, { whatsapp: true, correo: false })
    expect(c.reunion.estado).toBe('convocada')
    expect(c.bienes_padron).toBe(40)
    await expect(a.editarReunion(PH, r.id, { datos: { titulo: 'X', tipo: 'extraordinaria', modalidad: 'virtual', fecha_programada: lejos } })).rejects.toMatchObject({ estado: 409 })
    await expect(a.crearPunto(PH, r.id, 2, 'Tarde', null)).rejects.toMatchObject({ estado: 409 })
    expect((await a.constancias(PH, r.id)).length).toBeGreaterThan(0)
    expect((await a.reenviarConvocatoria(PH, r.id, { whatsapp: true, correo: false })).envios_whatsapp).toBeGreaterThan(0)
  })

  it('la mesa registra en un toque y no deja un bien en dos asistentes', async () => {
    const R = vid(4003)
    const [c] = await a.buscarEnMesa(PH, R, 'T1-401')
    expect(c?.codigo).toBe('T1-401')
    const reg = await a.registrarAsistente(PH, R, { persona_id: c!.representante_persona_id, bienes_propios: [c!.bien_privado_id] }, 'k2')
    expect(reg.asistente.bienes.map((b) => b.codigo)).toEqual(['T1-401'])
    await expect(a.registrarAsistente(PH, R, { persona_id: c!.representante_persona_id, bienes_propios: [c!.bien_privado_id] }, 'k3')).rejects.toMatchObject({ estado: 409 })
    expect((await a.buscarEnMesa(PH, R, 'T1-401'))[0]?.asistente_actual).toBe(reg.asistente.id)
    await expect(a.registrarAsistente(PH, R, { nombre: 'Ana', documento: '1', poderes: [{ bien_privado_id: bienesDemo()[20]!.id }] }, 'k4')).rejects.toMatchObject({ estado: 422 })
    const poder = await a.registrarAsistente(PH, R, { nombre: 'Ana', documento: '1', poderes: [{ bien_privado_id: bienesDemo()[20]!.id, soporte_archivo_id: vid(9) }] }, 'k5')
    expect(poder.asistente.bienes[0]?.calidad).toBe('apoderado')
    expect((await a.poderes(PH, R)).filter((p) => p.estado === 'pendiente')).toHaveLength(2)
  })

  it('salidas, reingresos, rótulos y revisión de poderes', async () => {
    const R = vid(4003)
    const asis = vid(4301)
    expect((await a.salida(PH, R, asis, 'se_retiro')).presente).toBe(false)
    await expect(a.salida(PH, R, asis, 'se_retiro')).rejects.toMatchObject({ estado: 409 })
    expect((await a.reingreso(PH, R, asis)).presente).toBe(true)
    await a.asignarRotulo(PH, R, asis, 'ASM-0001')
    await expect(a.asignarRotulo(PH, R, vid(4302), 'ASM-0001')).rejects.toMatchObject({ estado: 409 })
    expect((await a.asignarRotulo(PH, R, asis, null)).rotulo).toBeNull()
    const rechazado = await a.revisarPoder(PH, R, vid(4351), 'rechazado', 'Sin firma')
    expect(rechazado.estado).toBe('rechazado')
    await expect(a.revisarPoder(PH, R, vid(4351), 'verificado')).rejects.toMatchObject({ estado: 409 })
    expect((await a.asistentes(PH, R)).find((x) => x.id === vid(4304))?.bienes).toEqual([])
  })

  it('sin quórum no se instala y se convoca la segunda reunión; con quórum se conduce', async () => {
    const R = vid(4003)
    const t = await a.tablero(PH, R)
    expect(t.hay_quorum).toBe(false)
    expect(t.quorum.unidades_presentes).toBe(4)
    await expect(a.transicionReunion(PH, R, 'instalar')).rejects.toMatchObject({ codigo: 'conflicto' })
    await expect(a.transicionReunion(PH, R, 'cancelar')).rejects.toMatchObject({ estado: 422 })
    // Primero se propone; recién con la fecha revisada se envía (una fecha pasada se rechaza).
    const propuesta = await a.proponerSegunda(PH, R)
    expect(Date.parse(propuesta.fecha_programada)).toBeGreaterThan(Date.now())
    await expect(a.segundaConvocatoria(PH, R, { whatsapp: true, correo: true }, { ...propuesta, fecha_programada: new Date(Date.now() - 86_400_000).toISOString() })).rejects.toMatchObject({ estado: 422 })
    const lugar = 'Salón comunal, torre 2'
    const segunda = await a.segundaConvocatoria(PH, R, { whatsapp: true, correo: true }, { ...propuesta, lugar })
    expect(segunda.reunion.convocatoria).toBe('segunda')
    expect(segunda.reunion.lugar).toBe(lugar)
    expect((await a.detalleReunion(PH, R)).reunion.estado).toBe('cancelada')

    const I = vid(4004)
    const vivo = await a.tablero(PH, I)
    expect(vivo.hay_quorum).toBe(true)
    expect(vivo.punto_en_curso).toBe('Aprobación de estados financieros')
    expect((await a.fotoQuorum(PH, I)).porcentaje_coeficiente).toBe('55.00')
    expect((await a.estadoPunto(PH, I, vid(4043), 'en_curso')).estado).toBe('en_curso')
    expect((await a.detalleReunion(PH, I)).puntos.find((p) => p.id === vid(4042))?.estado).toBe('aplazado')
    expect((await a.transicionReunion(PH, I, 'suspender')).estado).toBe('suspendida')
    await expect(a.estadoPunto(PH, I, vid(4043), 'terminado')).rejects.toMatchObject({ codigo: 'conflicto_estado' })
    expect((await a.transicionReunion(PH, I, 'reanudar')).estado).toBe('instalada')
    expect((await a.transicionReunion(PH, I, 'cerrar')).estado).toBe('cerrada')
  })

  it('una ordinaria nueva trae el orden del día y las tres preguntas base, y ambos se reordenan', async () => {
    const fecha = new Date(Date.now() + 30 * 86_400_000).toISOString()
    const r = await a.crearReunion(PH, { titulo: 'Ordinaria', tipo: 'ordinaria', modalidad: 'presencial', fecha_programada: fecha }, 'k-base')
    const anio = new Date(fecha).getFullYear()
    const preguntas = await a.preguntas(PH, r.id)
    expect(preguntas.map((p) => p.enunciado)).toEqual([
      '¿Aprueba el orden del día?',
      `¿Aprueba los estados financieros del período ${anio - 1}?`,
      `¿Aprueba el presupuesto para el año ${anio}?`,
    ])
    const { puntos } = await a.detalleReunion(PH, r.id)
    expect(puntos.length).toBeGreaterThan(9)
    expect(preguntas.map((p) => p.punto_id)).toEqual([puntos[3]!.id, puntos[8]!.id, puntos[9]!.id])

    // Mover el último punto al primer lugar.
    const ids = puntos.map((p) => p.id)
    const nuevo = [ids.at(-1)!, ...ids.slice(0, -1)]
    const tras = await a.reordenarPuntos(PH, r.id, nuevo)
    expect(tras.map((p) => p.id)).toEqual(nuevo)
    await expect(a.reordenarPuntos(PH, r.id, ids.slice(1))).rejects.toMatchObject({ estado: 422 })

    const invertido = [...preguntas].reverse().map((p) => p.id)
    expect((await a.reordenarPreguntas(PH, r.id, invertido)).map((p) => p.id)).toEqual(invertido)
    expect((await a.preguntas(PH, r.id)).map((p) => p.id)).toEqual(invertido)
  })

  it('los puntos ya tratados conservan su lugar al reordenar durante la reunión', async () => {
    const I = vid(4004)
    const [tratado, curso, pendiente] = (await a.detalleReunion(PH, I)).puntos
    // Solo el tercero está pendiente: no hay con quién cambiarlo y pedir otro conjunto se rechaza.
    expect((await a.reordenarPuntos(PH, I, [pendiente!.id])).map((p) => p.id)).toEqual([tratado!.id, curso!.id, pendiente!.id])
    await expect(a.reordenarPuntos(PH, I, [tratado!.id, pendiente!.id])).rejects.toMatchObject({ estado: 422 })
  })

  it('la mesa corrige un registro adelantado pendiente y el documento se vuelve a comparar', async () => {
    const R = vid(4003)
    const [pendiente] = (await a.listarAutorregistros(PH, R)).filter((f) => !f.documento_coincide)
    await expect(a.corregirAutorregistro(PH, R, pendiente!.id, { nombre: ' ', documento: '1', telefono: null, correo: null })).rejects.toMatchObject({ estado: 422 })
    await expect(a.corregirAutorregistro(PH, R, pendiente!.id, { nombre: 'Otro', documento: '1', telefono: null, correo: null })).rejects.toMatchObject({ estado: 422 })
    await a.corregirAutorregistro(PH, R, pendiente!.id, { nombre: 'Persona Corregida', documento: '80000021', telefono: '573009998877', correo: null })
    const despues = (await a.listarAutorregistros(PH, R)).find((f) => f.id === pendiente!.id)!
    expect(despues).toMatchObject({ nombre: 'Persona Corregida', documento: '80000021', telefono: '573009998877' })
    expect(despues.documento_coincide).toBe(true)
  })

  it('morosos, anexos, lista, actas y rótulos', async () => {
    const C = vid(4002)
    const m = await a.marcarMorosos(PH, C, ['T1-101', 'X-999'])
    expect(m).toEqual({ marcados: 1, no_encontrados: ['X-999'] })
    await expect(a.marcarMorosos(PH, vid(4004), ['T1-101'])).rejects.toMatchObject({ estado: 409 })
    await a.anexarDocumento(PH, C, vid(8), 'presupuesto', 'Presupuesto')
    await a.quitarDocumento(PH, C, vid(8))
    expect((await a.detalleReunion(PH, C)).documentos).toEqual([])
    expect((await a.listarReuniones(PH, undefined, { estado: 'instalada' })).datos.map((r) => r.id)).toEqual([vid(4004)])
    expect((await a.transicionReunion(PH, C, 'abrir_registro')).estado).toBe('en_registro')
    expect((await a.quorum(PH, C)).unidades_total).toBe(40)
    const B = vid(4001)
    await a.borrarPunto(PH, B, vid(4012))
    expect((await a.detalleReunion(PH, B)).puntos.map((p) => p.titulo)).toEqual(['Verificación del quórum'])
  })

  it('en la sala, la mesa aprueba al apoderado con el poder aparte y queda presente; sin sala sigue ausente', async () => {
    const M = vid(4003)
    const lista = await a.listarAutorregistros(PH, M)
    const apoderado = lista.find((f) => !f.documento_coincide)!
    const propietario = lista.find((f) => f.documento_coincide)!

    const r = await a.aprobarAutorregistro(PH, M, apoderado.id, null, { soporteAparte: true, enSala: true })
    expect(r.asistente.presente).toBe(true)
    expect(r.asistente.bienes[0]).toMatchObject({ calidad: 'apoderado' })
    expect((await a.poderes(PH, M)).find((p) => p.bien_privado_id === r.asistente.bienes[0]!.bien_privado_id)).toMatchObject({ soporte_aparte: true, soporte_archivo_id: null })
    // Quien no está en la sala sigue ausente hasta entrar con su papeleta: el quórum no cuenta lo pendiente.
    expect((await a.aprobarAutorregistro(PH, M, propietario.id, null)).asistente.presente).toBe(false)
  })

  it('la mesa valida los registros remotos: aprueba como propietario, o como apoderado con soporte, y rechaza', async () => {
    const M = vid(4003)
    const lista = await a.listarAutorregistros(PH, M)
    const propietario = lista.find((f) => f.documento_coincide)!
    const apoderado = lista.find((f) => !f.documento_coincide)!
    expect(lista).toHaveLength(2)
    expect(propietario.representante_documento).toMatch(/^\*{4}\d{4}$/)

    const r1 = await a.aprobarAutorregistro(PH, M, propietario.id, null)
    expect(r1.asistente.bienes[0]).toMatchObject({ calidad: 'propietario' })
    expect(r1.asistente.presente).toBe(false)
    // Con otro documento entra como apoderado y esta asamblea exige el soporte del poder.
    await expect(a.aprobarAutorregistro(PH, M, apoderado.id, null)).rejects.toMatchObject({ estado: 422 })
    const r2 = await a.aprobarAutorregistro(PH, M, apoderado.id, vid(1))
    expect(r2.asistente.bienes[0]).toMatchObject({ calidad: 'apoderado' })
    await expect(a.aprobarAutorregistro(PH, M, apoderado.id, vid(1))).rejects.toMatchObject({ estado: 409 })

    // Rechazar libera el inmueble.
    const nuevo = (await import('@/api/publico')).autorregistrar
    const { bienesDemo: bienes } = await import('@/mocks/unidades')
    const { codigoDemo } = await import('@/mocks/asambleas')
    await nuevo(PH, M, { codigo_bien: bienes()[30]!.codigo, codigo: codigoDemo(30), nombre: 'Ana', documento: '12345678', telefono: '3001234567', correo: null })
    const pendiente = (await a.listarAutorregistros(PH, M)).find((f) => f.estado === 'pendiente')!
    await a.rechazarAutorregistro(PH, M, pendiente.id, 'No es el propietario')
    expect((await a.listarAutorregistros(PH, M)).find((f) => f.id === pendiente.id)).toMatchObject({ estado: 'rechazado', motivo: 'No es el propietario' })
  })

  it('con el registro cerrado solo entra quien la mesa autoriza como tardío; reabrir lo devuelve a la normalidad', async () => {
    const M = vid(4003)
    const PRESIDENTA = { autorizado_por: 'Ana Ruiz', comentario: 'Venía en camino' }
    await expect(a.transicionReunion(PH, vid(4002), 'cerrar_registro')).rejects.toMatchObject({ estado: 409 })
    await expect(a.transicionReunion(PH, M, 'reabrir_registro')).rejects.toMatchObject({ estado: 409 })
    expect((await a.transicionReunion(PH, M, 'cerrar_registro')).registro_cerrado_en).toBeTruthy()
    await expect(a.transicionReunion(PH, M, 'cerrar_registro')).rejects.toMatchObject({ estado: 409 })

    const [c] = await a.buscarEnMesa(PH, M, 'T1-401')
    const datos = { persona_id: c!.representante_persona_id, bienes_propios: [c!.bien_privado_id] }
    await expect(a.registrarAsistente(PH, M, datos, 'k-t1')).rejects.toMatchObject({ estado: 409 })
    const tardio = await a.registrarAsistente(PH, M, { ...datos, autorizacion_tardio: PRESIDENTA }, 'k-t2')
    expect(tardio.asistente.tardio_en).toBeTruthy()
    expect(tardio.asistente).toMatchObject({ tardio_aprobado_por: 'Ana Ruiz', tardio_comentario: 'Venía en camino' })

    // A quien ya es asistente no se le suman bienes, ni con autorización; quien ya había entrado reingresa sin ella.
    const libre = (await a.buscarEnMesa(PH, M, 'T1-402'))[0]!
    await expect(a.agregarPoder(PH, M, tardio.asistente.id, libre.bien_privado_id, vid(9))).rejects.toMatchObject({ estado: 409 })
    await expect(a.registrarAsistente(PH, M, { persona_id: c!.representante_persona_id, bienes_propios: [libre.bien_privado_id], autorizacion_tardio: PRESIDENTA }, 'k-t4')).rejects.toMatchObject({ estado: 409 })
    expect((await a.salida(PH, M, tardio.asistente.id, 'se_retiro')).presente).toBe(false)
    expect((await a.reingreso(PH, M, tardio.asistente.id)).presente).toBe(true)

    await expect(a.transicionReunion(PH, M, 'reabrir_registro')).rejects.toMatchObject({ estado: 422 })
    expect((await a.transicionReunion(PH, M, 'reabrir_registro', undefined, { autorizado_por: 'Luis Mora' })).registro_cerrado_en).toBeNull()
    expect(await a.autorizacionesRegistro(PH, M)).toMatchObject([
      { asistente_id: null, autorizado_por: 'Luis Mora', comentario: null },
      { asistente_id: tardio.asistente.id, autorizado_por: 'Ana Ruiz', comentario: 'Venía en camino' },
    ])
    // El acta las cuenta en orden cronológico.
    expect((await a.vistaActa(PH, M)).autorizaciones).toMatchObject([
      { motivo: `Ingreso tardío de ${tardio.asistente.nombre}`, autorizado_por: 'Ana Ruiz', comentario: 'Venía en camino' },
      { motivo: 'Reapertura del registro', autorizado_por: 'Luis Mora', comentario: null },
    ])
    const otro = (await a.buscarEnMesa(PH, M, 'T1-403'))[0]!
    const normal = await a.registrarAsistente(PH, M, { persona_id: otro.representante_persona_id, bienes_propios: [otro.bien_privado_id] }, 'k-t3')
    expect(normal.asistente.tardio_en).toBeUndefined()
  })

  it('los videos de la proyección se suben, se definen por URL (solo http) y se quitan; son 5 como máximo', async () => {
    const M = vid(4003)
    expect(await a.videosProyeccion(PH, M)).toEqual([])
    const archivo = new File([new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112])], 'bienvenida.mp4', { type: 'video/mp4' })
    const subido = await a.subirVideo(PH, M, archivo, 'Bienvenida')
    expect(subido).toMatchObject({ orden: 1, titulo: 'Bienvenida', origen: 'archivo', tamano_bytes: 8 })
    const porUrl = await a.agregarVideoUrl(PH, M, 'Cómo votar', 'https://medios.ph.co/votar.mp4')
    expect(porUrl).toMatchObject({ orden: 2, origen: 'url', url: 'https://medios.ph.co/votar.mp4' })
    await expect(a.agregarVideoUrl(PH, M, 'Malo', 'javascript:alert(1)')).rejects.toMatchObject({ estado: 422 })
    expect((await a.videosProyeccion(PH, M)).map((v) => v.titulo)).toEqual(['Bienvenida', 'Cómo votar'])

    for (let i = 0; i < 3; i++) await a.agregarVideoUrl(PH, M, `V${i}`, `https://medios.ph.co/${i}.mp4`)
    await expect(a.agregarVideoUrl(PH, M, 'Sobra', 'https://medios.ph.co/s.mp4')).rejects.toMatchObject({ estado: 409 })
    await a.quitarVideo(PH, M, subido.id)
    await expect(a.quitarVideo(PH, M, subido.id)).rejects.toMatchObject({ estado: 404 })
    expect(await a.videosProyeccion(PH, M)).toHaveLength(4)
  })

  it('la hoja de códigos sale en PDF y regenerar reinicia los bloqueos; antes de convocar no hay hoja', async () => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }))
    const hoja = await a.descargarHojaCodigos(PH, vid(4003))
    expect(hoja.nombre).toBe('codigos-registro.pdf')
    expect(await a.regenerarCodigos(PH, vid(4003))).toEqual({ bienes: 40 })
    await expect(a.descargarHojaCodigos(PH, vid(4001))).rejects.toMatchObject({ estado: 409 })
    await expect(a.regenerarCodigos(PH, vid(4004))).rejects.toMatchObject({ estado: 409 })
  })
})

describe('rótulos para votar en papel', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('sugiere un ejemplar por pregunta, entre 1 y el máximo', () => {
    expect(copiasSugeridas(0)).toBe(1)
    expect(copiasSugeridas(6)).toBe(6)
    expect(copiasSugeridas(99)).toBe(20)
  })

  it('el celular de la mesa: colombiano, extranjero con +, vacío o el del censo', () => {
    for (const v of ['', '3001234567', '300 123 4567', '573001234567', '+57 300-123-4567', '+34600111222']) expect(problemaCelular(v)).toBeNull()
    for (const v of ['300123456', '30012345678', '6015551234', '+57300123456', '34600111222', 'abc']) expect(problemaCelular(v)).toContain('10 dígitos')
    expect(problemaCelular('34600111222', '34600111222')).toBeNull()
  })

  it('valida el paquete igual que el backend', () => {
    const bueno = { desde: 1, cantidad: 100, copias: 4, porFila: 4 }
    // Los rótulos son solo números: no hay prefijo que exigir.
    expect(problemaRotulos(bueno)).toBeNull()
    expect(problemaRotulos({ ...bueno, cantidad: 1001 })).toContain('1 a 1000')
    expect(problemaRotulos({ ...bueno, copias: 0 })).toContain('1 a 20')
    expect(problemaRotulos({ ...bueno, copias: 21 })).toContain('1 a 20')
    expect(problemaRotulos({ ...bueno, cantidad: 1000, copias: 6 })).toContain('imprima por partes')
    expect(problemaRotulos({ ...bueno, desde: Number.NaN })).toContain('entero')
    expect(problemaRotulos({ ...bueno, porFila: 7 })).toContain('1 a 6')
    expect(problemaRotulos({ ...bueno, porFila: 0 })).toContain('1 a 6')
  })

  it('el backend de demostración rechaza ejemplares fuera de rango y acepta cuántos por línea', async () => {
    const base = { desde: 1, cantidad: 10, copias: 3, porFila: 3 }
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }))
    await expect(a.imprimirRotulos(PH, base)).resolves.toMatchObject({ nombre: 'rotulos.pdf' })
    await expect(a.imprimirRotulos(PH, { ...base, copias: 0 })).rejects.toMatchObject({ estado: 422 })
  })
})
