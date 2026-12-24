import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Escrutinio, Modalidad } from '@/api/tipos'
import { limpiar } from '@/api/tokens'
import EscrutinioPregunta from '@/hud/componentes/EscrutinioPregunta.vue'
import HudPasos from '@/hud/componentes/HudPasos.vue'
import LectorQr from '@/hud/componentes/LectorQr.vue'
import MedidorQuorum from '@/hud/componentes/MedidorQuorum.vue'
import EditorPregunta from '@/modulos/asambleas/componentes/EditorPregunta.vue'
import BuscadorMesa from '@/modulos/asambleas/componentes/BuscadorMesa.vue'
import AgregarBienAsistente from '@/modulos/asambleas/componentes/AgregarBienAsistente.vue'
import ImprimirRotulos from '@/modulos/asambleas/componentes/ImprimirRotulos.vue'
import CierreRegistro from '@/modulos/asambleas/componentes/CierreRegistro.vue'
import CorregirRegistro from '@/modulos/asambleas/componentes/CorregirRegistro.vue'
import OrdenDelDia from '@/modulos/asambleas/componentes/OrdenDelDia.vue'
import SegundaConvocatoria from '@/modulos/asambleas/componentes/SegundaConvocatoria.vue'
import { agregarPoder, agregarVideoUrl, aprobarAutorregistro, asignarRotulo, asistentes as listarAsistentes, buscarEnMesa, detalleReunion, listarAutorregistros, poderes as listarPoderes, reenviarConfirmacion, registrarAsistente, transicionReunion } from '@/modulos/asambleas/api'
import RegistrosPorValidar from '@/modulos/asambleas/componentes/RegistrosPorValidar.vue'
import ListaAsistentes from '@/modulos/asambleas/componentes/ListaAsistentes.vue'
import PanelConvocada from '@/modulos/asambleas/componentes/PanelConvocada.vue'
import VideosEnBucle from '@/modulos/asambleas/componentes/VideosEnBucle.vue'
import ActaView from '@/modulos/asambleas/vistas/ActaView.vue'
import VideosProyeccion from '@/modulos/asambleas/componentes/VideosProyeccion.vue'
import { useEntidad } from '@/stores/entidad'
import { useSesion } from '@/stores/sesion'
import { compararCodigos } from '@/formato/codigos'
import { conRespuesta, prepararConDemo } from './ayudantes'

const PH = '01930000-0000-7000-8000-000000000001'
const PRESIDENTA = { autorizado_por: 'Ana Ruiz, presidenta', comentario: 'Venía en camino' }
const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div />' } }] })

describe('MedidorQuorum', () => {
  const base = { porcentajeCoeficiente: '42.5', unidadesPresentes: 17, unidadesTotal: 40, asistentes: 12 }

  it('sin quórum muestra cuánto falta y marca el umbral', () => {
    const w = mount(MedidorQuorum, { props: { ...base, hayQuorum: false, umbral: '50' } })
    expect(w.text()).toContain('42,50 %')
    expect(w.get('[role="status"]').text()).toBe('Falta quórum (más del 50 %)')
    expect(w.get('[role="meter"]').attributes('aria-valuenow')).toBe('42.5')
    expect(w.get('.relleno').attributes('style')).toContain('width: 42.5%')
    expect(w.get('.umbral').attributes('style')).toContain('left: 50%')
    expect(w.text()).toContain('17 de 40 unidades · 12 asistentes')
  })

  it('con quórum lo dice y en segunda convocatoria no hay umbral', () => {
    const w = mount(MedidorQuorum, { props: { ...base, asistentes: 1, hayQuorum: true, umbral: null } })
    expect(w.get('[role="status"]').text()).toBe('Hay quórum')
    expect(w.find('.umbral').exists()).toBe(false)
    expect(w.classes()).toContain('ok')
    expect(w.text()).toContain('1 asistente')
  })
})

describe('HudPasos', () => {
  const pasos = [{ id: 'a', texto: 'Datos' }, { id: 'b', texto: 'Orden' }, { id: 'c', texto: 'Convocar' }]

  it('marca el paso actual y no deja saltar adelante', async () => {
    const w = mount(HudPasos, { props: { pasos, actual: 'b' } })
    const botones = w.findAll('button')
    expect(botones[1]!.attributes('aria-current')).toBe('step')
    expect(botones[2]!.attributes('disabled')).toBeDefined()
    await botones[0]!.trigger('click')
    expect(w.emitted('ir')).toEqual([['a']])
  })

  it('libre: se puede ir a cualquier paso', () => {
    const w = mount(HudPasos, { props: { pasos, actual: 'a', libre: true } })
    expect(w.findAll('button')[2]!.attributes('disabled')).toBeUndefined()
  })
})

describe('LectorQr con otros formatos', () => {
  it('lee rótulos Code 128 desde el teclado con su propia ayuda', async () => {
    const w = mount(LectorQr, { props: { etiqueta: 'Código del rótulo', formatos: ['code_128'], ayuda: 'Pase el rótulo.' } })
    expect(w.text()).toContain('Pase el rótulo.')
    await w.get('input').setValue('ASM-0007')
    await w.get('form').trigger('submit')
    expect(w.emitted('leido')).toEqual([['ASM-0007']])
  })
})

describe('EscrutinioPregunta', () => {
  const conteo = (unidades: number) => ({ coeficiente: (unidades * 0.025).toFixed(8), unidades })
  const base: Escrutinio = {
    base_computo: 'coeficiente', regla: { regla: 'simple' }, habilitados: conteo(20), total: conteo(40), votantes: conteo(16), sin_votar: conteo(4),
    abstencion: { conteo: conteo(4), porcentaje_coeficiente: '20.0000', porcentaje_unidades: '20.0000' },
    opciones: [
      { opcion_id: 'si', texto: 'Sí', en_blanco: false, votos: conteo(12), porcentaje_coeficiente: '60.0000', porcentaje_unidades: '60.0000', aprobada: true, aprobada_en_otra_base: false, cupos: null },
      { opcion_id: 'no', texto: 'No', en_blanco: false, votos: conteo(4), porcentaje_coeficiente: '20.0000', porcentaje_unidades: '20.0000', aprobada: null, aprobada_en_otra_base: null, cupos: null },
    ],
    decision: { decision: 'aprobada' }, advertencia_unidades: false,
  }

  it('nominal: decisión, barras por opción en la base y la otra base', () => {
    const w = mount(EscrutinioPregunta, { props: { escrutinio: base } })
    expect(w.text()).toContain('Aprobada')
    expect(w.text()).toContain('Por coeficiente')
    const opciones = w.get('ul[aria-label="Resultados por opción"]').findAll('li')
    expect(opciones).toHaveLength(3)
    expect(opciones[2]?.text()).toMatch(/Abstención.*20,00 %.*4 unidades · suma de coeficientes: 10,000000 %$/)
    expect(opciones[0]?.text()).toContain('60,00 %')
    expect(opciones[0]?.text()).toContain('12 unidades · suma de coeficientes: 30,000000 % · alcanza la mayoría · en la otra base no la alcanzaría')
    expect(opciones[0]?.classes()).toContain('ganadora')
    expect(opciones[0]?.get('.relleno').attributes('style')).toContain('width: 60%')
    expect(w.text()).toContain('Votaron 16 de 20 bienes habilitados (80,0 % de participación). Suma de coeficientes que votaron: 40,000000 % de 50,000000 % habilitados.')
    expect(w.text()).toContain('Participación por respuesta')
    expect(w.text()).not.toContain('reservada')
  })

  it('reservada y abierta: aclara que solo hay totales y que el resultado es parcial', () => {
    const w = mount(EscrutinioPregunta, { props: { escrutinio: base, reservada: true, abierta: true, etiqueta: 'Parcial' } })
    expect(w.text()).toContain('Votación abierta: resultado parcial')
    expect(w.text()).toContain('Votación reservada: solo se publican los totales.')
    expect(w.get('ul[aria-label="Parcial"]').findAll('li')).toHaveLength(2)
    expect(w.text()).not.toContain('Abstención')
  })

  it('por unidades advierte el riesgo legal; en elecciones muestra los cupos', () => {
    const w = mount(EscrutinioPregunta, {
      props: {
        escrutinio: {
          ...base, base_computo: 'unidades', advertencia_unidades: true,
          decision: { decision: 'reparto', cociente: '8', empate: false, sin_asignar: 0, cupos: [{ opcion_id: 'si', por_cociente: 2, por_residuo: 0, residuo: '0' }] },
        },
      },
    })
    expect(w.text()).toContain('la Ley 675 exige coeficientes')
    expect(w.text()).toContain('Por unidades')
    expect(w.text()).toContain('12 unidades · suma de coeficientes: 30,000000 % · alcanza la mayoría')
    expect(w.text()).toContain('2 cupos')
    expect(w.text()).toContain('0 cupos')
  })

  it('sin `aprobada` en la respuesta (campo opcional del contrato) no compara con la otra base', () => {
    const sinDecidir = base.opciones.map((o) => ({ opcion_id: o.opcion_id, texto: o.texto, en_blanco: o.en_blanco, votos: o.votos, porcentaje_coeficiente: o.porcentaje_coeficiente, porcentaje_unidades: o.porcentaje_unidades }))
    const w = mount(EscrutinioPregunta, { props: { escrutinio: { ...base, opciones: sinDecidir } } })
    const opciones = w.get('ul[aria-label="Resultados por opción"]').findAll('li')
    expect(opciones[0]?.text()).toContain('12 unidades')
    expect(w.text()).not.toContain('alcanza')
  })
})

describe('EditorPregunta', () => {
  it('valida antes de enviar y emite la petición lista', async () => {
    const w = mount(EditorPregunta, { props: { entidadId: 'ph' } })
    await w.get('form').trigger('submit')
    expect(w.get('[role="alert"]').text()).toBe('Escriba la pregunta.')
    expect(w.emitted('guardar')).toBeUndefined()
    await w.get('textarea').setValue('¿Aprueba el presupuesto?')
    expect(w.text()).toContain('La abstención se calcula al cerrar')
    await w.get('form').trigger('submit')
    expect(w.emitted('guardar')?.[0]?.[0]).toMatchObject({ enunciado: '¿Aprueba el presupuesto?', tipo: 'si_no' })
  })

  it('en una elección pide planchas y cupos, y muestra el error del backend', async () => {
    const w = mount(EditorPregunta, { props: { entidadId: 'ph', error: 'La reunión ya terminó.' } })
    expect(w.get('[role="alert"]').text()).toBe('La reunión ya terminó.')
    await w.get('select').setValue('eleccion')
    expect(w.text()).toContain('Planchas o candidatos')
    expect(w.text()).toContain('Cupos a proveer')
    await w.get('textarea').setValue('Consejo')
    const planchas = w.findAll('input').filter((i) => i.attributes('type') !== 'checkbox')
    await planchas[0]?.setValue('Plancha 1')
    await w.get('form').trigger('submit')
    expect(w.emitted('guardar')?.[0]?.[0]).toMatchObject({ tipo: 'eleccion', cupos: 1, opciones: [{ texto: 'Plancha 1' }, { texto: 'Voto en blanco', en_blanco: true }] })
  })
})

describe('PanelConvocada', () => {
  beforeEach(async () => {
    limpiar(false)
    prepararConDemo()
    await useSesion().iniciar('admin', 'x')
  })

  it('muestra los códigos de los bienes y distingue correo enviado de correo recibido', async () => {
    const w = mount(PanelConvocada, { props: { entidadId: PH, reunionId: '01930000-0000-7000-8000-000000004002', moraEditable: false, modalidad: 'presencial' }, global: { plugins: [router] } })
    await vi.waitFor(async () => {
      await flushPromises()
      expect(w.text()).not.toContain('Cargando')
    })
    const filas = w.findAll('ul[aria-label="Constancias de envío"] li')
    expect(filas).toHaveLength(5)
    expect(filas[0]!.text()).toContain('T1-')
    const textos = filas.map((f) => f.text())
    expect(textos.filter((t) => t.includes('Recibido'))).toHaveLength(1)
    expect(textos.filter((t) => t.includes('Enviado'))).toHaveLength(1)
    // Leído y entregado de WhatsApp + el correo recibido.
    expect(w.text()).toContain('3 de 5 envíos confirmados')
    w.unmount()
  })

  it('el reenvío y los rótulos van arriba, antes de las tarjetas, y las tarjetas siguen el orden de los bienes', async () => {
    const w = mount(PanelConvocada, { props: { entidadId: PH, reunionId: '01930000-0000-7000-8000-000000004002', moraEditable: false, reenviable: true, modalidad: 'presencial' }, global: { plugins: [router] } })
    await vi.waitFor(async () => {
      await flushPromises()
      expect(w.text()).not.toContain('Cargando')
    })
    const html = w.html()
    expect(html.indexOf('Reenviar la convocatoria')).toBeGreaterThan(-1)
    expect(html.indexOf('Reenviar la convocatoria')).toBeLessThan(html.indexOf('Constancias de envío'))
    expect(w.text()).toContain('Imprimir rótulos')
    const codigos = w.findAll('ul[aria-label="Constancias de envío"] li strong').map((x) => x.text())
    expect(codigos).toEqual([...codigos].sort(compararCodigos))
    w.unmount()
  })
})

describe('PanelConvocada: asistentes remotos', () => {
  const MIXTA = '01930000-0000-7000-8000-000000004003'

  beforeEach(async () => {
    limpiar(false)
    prepararConDemo()
    await useSesion().iniciar('admin', 'x')
    await useEntidad().entrar(PH)
  })

  const montar = async (modalidad: Modalidad, registroAbierto = false) => {
    const w = mount(PanelConvocada, {
      props: { entidadId: PH, reunionId: MIXTA, moraEditable: false, modalidad, exigeSoporte: true, registroAbierto },
      global: { plugins: [router] },
    })
    await vi.waitFor(async () => {
      await flushPromises()
      expect(w.text()).not.toContain('Cargando')
    })
    return w
  }

  it('una presencial ofrece adelantar el registro con código, sin hoja de códigos en papel', async () => {
    const w = await montar('presencial')
    expect(w.text()).toContain('Código para adelantar el registro')
    expect(w.text()).toContain('No hace falta imprimir los códigos')
    expect(w.text()).not.toContain('Hoja de códigos (PDF)')
    expect(w.text()).toContain('Registros por validar')
    w.unmount()
  })

  it('una consulta por escrito no muestra códigos ni registros por validar', async () => {
    const w = await montar('escrita')
    expect(w.text()).not.toContain('Código para adelantar el registro')
    expect(w.text()).not.toContain('Código de registro de asistentes remotos')
    expect(w.text()).not.toContain('Registros por validar')
    w.unmount()
  })

  it('en una mixta con el registro sin abrir no se aprueba a quien está en la sala', async () => {
    const w = await montar('mixta', false)
    const fila = w.findAll('ul[aria-label="Registros por validar"] li')[0]!
    const botones = fila.findAll('button')
    expect(botones.find((b) => b.text().startsWith('Aprobar en la sala'))!.attributes('disabled')).toBeDefined()
    expect(botones.find((b) => b.text().startsWith('Aprobar el registro'))!.attributes('disabled')).toBeUndefined()
    expect(w.text()).toContain('Abra el registro para aprobar a quien está en la sala.')
    w.unmount()
  })

  it('ofrece la hoja de códigos, el enlace de registro y regenerar con confirmación', async () => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }))
    const w = await montar('mixta')
    expect(w.text()).toContain('Código de registro de asistentes remotos')
    expect(w.text()).toContain(`/registro-asamblea/${PH}/${MIXTA}`)
    expect(w.text()).toContain('Tres errores seguidos bloquean el inmueble 15 minutos.')
    await w.findAll('button').find((b) => b.text().includes('Regenerar los códigos'))!.trigger('click')
    await flushPromises()
    await w.findAll('button').find((b) => b.text() === 'Regenerar')!.trigger('click')
    await vi.waitFor(async () => {
      await flushPromises()
      expect(w.text()).toContain('Se generaron códigos nuevos para 40 bien(es).')
    })
    w.unmount()
  })

  it('la mesa ve los registros pendientes, los compara con el padrón y aprueba el que coincide', async () => {
    const w = await montar('mixta')
    const filas = w.findAll('ul[aria-label="Registros por validar"] li')
    expect(filas).toHaveLength(2)
    expect(w.text()).toContain('El documento coincide: entra como propietario')
    expect(w.text()).toContain('El documento no coincide: entraría como apoderado')
    expect(w.text()).toContain('Mientras no se inicie la asamblea no se envía ningún mensaje.')
    await filas.find((f) => f.text().includes('El documento coincide'))!.findAll('button').find((b) => b.text().startsWith('Aprobar el registro'))!.trigger('click')
    await vi.waitFor(async () => {
      await flushPromises()
      expect(w.findAll('ul[aria-label="Registros por validar"] li')).toHaveLength(1)
    })
    expect(w.text()).toContain('Recibirá la confirmación cuando se inicie la asamblea.')
    w.unmount()
  })
})

/** Campo de texto de un formulario, localizado por el texto de su etiqueta (`for` → `id`). */
function campoDe(w: ReturnType<typeof mount>, etiqueta: string) {
  const para = w.findAll('label').find((l) => l.text().includes(etiqueta))?.attributes('for')
  return w.get<HTMLInputElement>(`#${para}`)
}

describe('ImprimirRotulos', () => {
  beforeEach(async () => {
    limpiar(false)
    prepararConDemo()
    await useSesion().iniciar('admin', 'x')
  })

  it('sugiere un ejemplar por pregunta de la asamblea y calcula el total', async () => {
    const w = mount(ImprimirRotulos, { props: { entidadId: PH, reunionId: '01930000-0000-7000-8000-000000004004', abierto: false }, global: { plugins: [router] } })
    await w.setProps({ abierto: true })
    await vi.waitFor(async () => {
      await flushPromises()
      expect(w.text()).toContain('La asamblea tiene 4 pregunta(s)')
    })
    expect(campoDe(w, 'Ejemplares de cada número').element.value).toBe('4')
    expect(w.text()).toContain('Se imprimirán 200 rótulos en total')
    expect(campoDe(w, 'Cuántos por línea').element.value).toBe('4')
    expect(w.text()).not.toContain('Tamaño')
    w.unmount()
  })

  it('los rótulos por línea siguen a los ejemplares hasta que se cambian', async () => {
    const w = mount(ImprimirRotulos, { props: { entidadId: PH, reunionId: '01930000-0000-7000-8000-000000004004', abierto: true }, global: { plugins: [router] } })
    await flushPromises()
    await campoDe(w, 'Ejemplares de cada número').setValue('6')
    expect(campoDe(w, 'Cuántos por línea').element.value).toBe('6')
    await campoDe(w, 'Cuántos por línea').setValue('3')
    await campoDe(w, 'Ejemplares de cada número').setValue('5')
    expect(campoDe(w, 'Cuántos por línea').element.value).toBe('3')
    w.unmount()
  })

  it('no descarga con ejemplares fuera de rango y lo explica', async () => {
    const w = mount(ImprimirRotulos, { props: { entidadId: PH, reunionId: '01930000-0000-7000-8000-000000004004', abierto: true }, global: { plugins: [router] } })
    await flushPromises()
    await campoDe(w, 'Ejemplares de cada número').setValue('0')
    await w.get('form').trigger('submit')
    await flushPromises()
    expect(w.get('[role="alert"]').text()).toContain('Los ejemplares de cada rótulo van de 1 a 20')
    w.unmount()
  })
})

describe('AgregarBienAsistente', () => {
  const REGISTRO = '01930000-0000-7000-8000-000000004003'

  beforeEach(async () => {
    limpiar(false)
    prepararConDemo()
    await useSesion().iniciar('admin', 'x')
  })

  /** Un asistente registrado y un bien libre de otro propietario. */
  async function preparar() {
    const asistente = (await listarAsistentes(PH, REGISTRO))[1]!
    const libre = (await buscarEnMesa(PH, REGISTRO, 'T1-')).find((c) => !c.asistente_actual && c.representante_persona_id !== asistente.persona_id)!
    return { asistente, libre }
  }

  async function buscarLibre(w: ReturnType<typeof mount>, codigo: string) {
    await campoDe(w, 'Buscar inmueble').setValue(codigo)
    await vi.waitFor(async () => {
      await flushPromises()
      expect(w.find('ul[aria-label="Inmuebles encontrados"]').exists()).toBe(true)
    })
  }

  it('suma un bien de otro propietario con poder y el asistente sigue siendo uno solo', async () => {
    const { asistente, libre } = await preparar()
    const antes = await listarAsistentes(PH, REGISTRO)
    const w = mount(AgregarBienAsistente, { props: { entidadId: PH, reunionId: REGISTRO, asistente, exigeSoporte: true, abierto: true }, global: { plugins: [router] } })
    await buscarLibre(w, libre.codigo)
    const poder = w.findAll('button').find((b) => b.text().includes('Con poder'))!
    await poder.trigger('click')
    expect(w.text()).toContain('se agrega con poder')
    await w.get('input[type="checkbox"]').setValue(true) // la asamblea de la demo exige soporte: llegó en físico
    await w.findAll('button').find((b) => b.text() === 'Agregar con poder')!.trigger('click')
    await vi.waitFor(() => expect(w.emitted('agregado')).toHaveLength(1))
    expect(String(w.emitted('agregado')![0]![0])).toContain(libre.codigo)

    const despues = await listarAsistentes(PH, REGISTRO)
    expect(despues).toHaveLength(antes.length)
    expect(despues.find((a) => a.id === asistente.id)!.bienes).toHaveLength(asistente.bienes.length + 1)
    w.unmount()
  })

  it('si la asamblea exige el soporte del poder, no agrega sin él', async () => {
    const { asistente, libre } = await preparar()
    const w = mount(AgregarBienAsistente, { props: { entidadId: PH, reunionId: REGISTRO, asistente, exigeSoporte: true, abierto: true }, global: { plugins: [router] } })
    await buscarLibre(w, libre.codigo)
    await w.findAll('button').find((b) => b.text().includes('Con poder'))!.trigger('click')
    await w.findAll('button').find((b) => b.text() === 'Agregar con poder')!.trigger('click')
    await flushPromises()
    expect(w.get('[role="alert"]').text()).toContain('exige el soporte')
    expect(w.emitted('agregado')).toBeUndefined()
    w.unmount()
  })

  it('con el soporte entregado aparte se agrega sin adjuntar el archivo aunque la asamblea lo exija', async () => {
    const { asistente, libre } = await preparar()
    const w = mount(AgregarBienAsistente, { props: { entidadId: PH, reunionId: REGISTRO, asistente, exigeSoporte: true, abierto: true }, global: { plugins: [router] } })
    await buscarLibre(w, libre.codigo)
    await w.findAll('button').find((b) => b.text().includes('Con poder'))!.trigger('click')
    await w.get('input[type="checkbox"]').setValue(true)
    await w.findAll('button').find((b) => b.text() === 'Agregar con poder')!.trigger('click')
    await vi.waitFor(() => expect(w.emitted('agregado')).toHaveLength(1))

    const poder = (await listarPoderes(PH, REGISTRO)).find((p) => p.bien_privado_id === libre.bien_privado_id)!
    expect(poder.soporte_aparte).toBe(true)
    expect(poder.soporte_archivo_id).toBeNull()
    expect(poder.estado).toBe('pendiente')
    w.unmount()
  })

  it('con un código, abre con ese inmueble ya buscado', async () => {
    const { asistente, libre } = await preparar()
    const w = mount(AgregarBienAsistente, { props: { entidadId: PH, reunionId: REGISTRO, asistente, exigeSoporte: false, abierto: false }, global: { plugins: [router] } })
    await w.setProps({ codigo: libre.codigo, abierto: true })
    await vi.waitFor(() => expect(w.find('ul[aria-label="Inmuebles encontrados"]').text()).toContain(libre.codigo))
    w.unmount()
  })

  it('el asistente que suma un bien sube al primer lugar de la lista de la mesa', async () => {
    const { asistente, libre } = await preparar()
    await agregarPoder(PH, REGISTRO, asistente.id, libre.bien_privado_id, null, true)
    expect((await listarAsistentes(PH, REGISTRO))[0]!.id).toBe(asistente.id)
  })

  it('al buscar un bien ya registrado, el buscador ofrece «Agregar inmueble» para ese asistente', async () => {
    const asistente = (await listarAsistentes(PH, REGISTRO))[1]!
    const w = mount(BuscadorMesa, { props: { entidadId: PH, reunionId: REGISTRO, modalidad: 'mixta', exigeSoporte: false }, global: { plugins: [router] } })
    await campoDe(w, 'Buscar en el padrón').setValue(asistente.bienes[0]!.codigo)
    await vi.waitFor(async () => {
      await flushPromises()
      expect(w.text()).toContain('Ya registrado')
    })
    await w.findAll('button').find((b) => b.text().includes('Agregar inmueble'))!.trigger('click')
    expect(w.emitted('agregarInmueble')![0]).toEqual([asistente.id])
    // Con el registro cerrado no se ofrece, ni autorizando tardíos.
    await w.setProps({ registroCerrado: true, autorizacionTardio: PRESIDENTA })
    expect(w.text()).toContain('Ya registrado')
    expect(w.text()).not.toContain('Agregar inmueble')
    w.unmount()
  })

  /** Busca un bien libre (con representante, sin asistente ni registro adelantado) y deja los resultados en pantalla. */
  async function buscarBienLibre(w: ReturnType<typeof mount>) {
    const libre = (await buscarEnMesa(PH, REGISTRO, 'T1-')).find((c) => !c.asistente_actual && !c.autorregistro_pendiente_id && c.representante_persona_id)!
    await campoDe(w, 'Buscar en el padrón').setValue(libre.codigo)
    await vi.waitFor(async () => {
      await flushPromises()
      expect(w.find('ul[aria-label="Coincidencias en el padrón"] button').exists()).toBe(true)
    })
    return libre
  }

  it('la card ofrece Registrar, Rótulo y Con poder, en ese orden', async () => {
    const w = mount(BuscadorMesa, { props: { entidadId: PH, reunionId: REGISTRO, modalidad: 'presencial', exigeSoporte: false }, global: { plugins: [router] } })
    await buscarBienLibre(w)
    const botones = w.findAll('ul[aria-label="Coincidencias en el padrón"] button').map((b) => b.text())
    expect(botones.map((t) => t.split(' ')[0])).toEqual(['Registrar', 'Rótulo', 'Con'])
    w.unmount()
  })

  /** Abre el campo del celular del primer resultado con «Registrar». */
  async function abrirCelular(w: ReturnType<typeof mount>) {
    await w.findAll('button').find((b) => b.text().startsWith('Registrar a '))!.trigger('click')
    await flushPromises()
    return campoDe(w, 'Celular para votar por WhatsApp')
  }
  const montarMesa = () =>
    mount(BuscadorMesa, { props: { entidadId: PH, reunionId: REGISTRO, modalidad: 'presencial', exigeSoporte: false }, attachTo: document.body, global: { plugins: [router] } })
  const asistenteDe = async (codigo: string) => (await listarAsistentes(PH, REGISTRO)).find((a) => a.bienes.some((b) => b.codigo === codigo))

  it('«Registrar» no registra todavía: pide el celular, con el del censo listo para confirmar o reemplazar', async () => {
    const w = montarMesa()
    const libre = await buscarBienLibre(w)
    const campo = await abrirCelular(w)
    expect(document.activeElement).toBe(campo.element)
    expect(campo.element.value).toBe(libre.representante_telefono)
    expect(w.emitted('registrado')).toBeUndefined()
    expect(await asistenteDe(libre.codigo)).toBeUndefined()
    w.unmount()
  })

  it('con el celular digitado y Enter, registra la asistencia con ese número', async () => {
    const w = montarMesa()
    const libre = await buscarBienLibre(w)
    await (await abrirCelular(w)).setValue('3009876543')
    await w.get('form.campo-celular').trigger('submit')
    await vi.waitFor(() => expect(w.emitted('registrado')).toHaveLength(1))
    expect((await asistenteDe(libre.codigo))!.telefono).toBe('3009876543')
    expect(w.find('.campo-celular').exists()).toBe(false)
    w.unmount()
  })

  it('si el celular ya es de otro asistente no registra y ofrece agregarle ese inmueble', async () => {
    const w = montarMesa()
    const ana = (await listarAsistentes(PH, REGISTRO))[0]!
    await reenviarConfirmacion(PH, REGISTRO, ana.id, '573009876543')
    const libre = await buscarBienLibre(w)
    await (await abrirCelular(w)).setValue('300 987 6543')
    await w.get('form.campo-celular').trigger('submit')
    const oferta = `Agregar ${libre.codigo} a ${ana.nombre}`
    await vi.waitFor(() => expect(w.findAll('button').some((b) => b.text() === oferta)).toBe(true))
    expect(w.get('[role="alert"]').text()).toContain(`ya está registrado en esta asamblea con ${ana.nombre}`)
    expect(w.emitted('registrado')).toBeUndefined()
    expect(await asistenteDe(libre.codigo)).toBeUndefined()

    await w.findAll('button').find((b) => b.text() === oferta)!.trigger('click')
    expect(w.emitted('agregarInmueble')).toEqual([[ana.id, libre.codigo]])
    expect(w.find('[role="alert"]').exists()).toBe(false)
    w.unmount()
  })

  it('«Con poder» con un celular en uso también lo ofrece, y con el registro cerrado no', async () => {
    const w = montarMesa()
    const ana = (await listarAsistentes(PH, REGISTRO))[0]!
    await reenviarConfirmacion(PH, REGISTRO, ana.id, '3009876543')
    const libre = await buscarBienLibre(w)
    const oferta = () => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === `Agregar ${libre.codigo} a ${ana.nombre}`)
    await w.findAll('button').find((b) => b.text().startsWith('Con poder'))!.trigger('click')
    await flushPromises()
    await campoDe(w, 'Nombre del apoderado').setValue('Pedro Gómez')
    await campoDe(w, 'Documento del apoderado').setValue('1020304050')
    await campoDe(w, 'Celular (opcional, para votar por WhatsApp)').setValue('3009876543')
    await w.get('#formulario-poder input[type="checkbox"]').setValue(true) // la asamblea de la demo exige soporte
    await w.get('#formulario-poder').trigger('submit')
    await vi.waitFor(() => expect(oferta()).toBeDefined())

    await w.setProps({ registroCerrado: true, autorizacionTardio: PRESIDENTA })
    await w.get('#formulario-poder').trigger('submit')
    await vi.waitFor(() => expect(w.get('#formulario-poder [role="alert"]').text()).toContain('ya está registrado en esta asamblea'))
    await flushPromises()
    expect(oferta()).toBeUndefined()
    w.unmount()
  })

  it('un celular incompleto no registra y el campo sigue abierto con lo escrito', async () => {
    const w = montarMesa()
    const libre = await buscarBienLibre(w)
    const campo = await abrirCelular(w)
    await campo.setValue('300987654')
    await w.get('form.campo-celular').trigger('submit')
    await flushPromises()
    expect(w.get('[role="alert"]').text()).toContain('10 dígitos')
    expect(campo.element.value).toBe('300987654')
    expect(w.emitted('registrado')).toBeUndefined()
    expect(await asistenteDe(libre.codigo)).toBeUndefined()
    w.unmount()
  })

  it('el campo del celular y el del rótulo no se abren a la vez, y Escape regresa a la búsqueda', async () => {
    const w = montarMesa()
    await buscarBienLibre(w)
    await abrirCelular(w)
    await w.findAll('button').find((b) => b.text().startsWith('Rótulo'))!.trigger('click')
    expect(w.find('.campo-celular').exists()).toBe(false)
    expect(w.find('.campo-rotulo').exists()).toBe(true)
    await (await abrirCelular(w)).trigger('keydown', { key: 'Escape' })
    expect(w.find('.campo-captura').exists()).toBe(false)
    expect(document.activeElement).toBe(campoDe(w, 'Buscar en el padrón').element)
    w.unmount()
  })

  it('con el rótulo leído y Enter, registra la asistencia y liga el rótulo en una sola petición', async () => {
    const w = mount(BuscadorMesa, { props: { entidadId: PH, reunionId: REGISTRO, modalidad: 'presencial', exigeSoporte: false }, attachTo: document.body, global: { plugins: [router] } })
    const libre = await buscarBienLibre(w)
    expect(w.find('.campo-rotulo').exists()).toBe(false)
    await w.findAll('button').find((b) => b.text().startsWith('Rótulo'))!.trigger('click')
    await flushPromises()
    const campo = campoDe(w, 'Rótulo')
    expect(document.activeElement).toBe(campo.element)
    await campo.setValue('r-0901')
    await w.get('form.campo-rotulo').trigger('submit')
    await vi.waitFor(() => expect(w.emitted('registrado')).toHaveLength(1))

    const asistente = (await listarAsistentes(PH, REGISTRO)).find((a) => a.bienes.some((b) => b.codigo === libre.codigo))!
    expect(asistente.rotulo).toBe('R-0901')
    expect(w.find('.campo-rotulo').exists()).toBe(false)
    w.unmount()
  })

  it('si el rótulo ya lo tiene otro asistente no queda registrado y el campo sigue abierto', async () => {
    const ocupado = 'R-0001'
    await asignarRotulo(PH, REGISTRO, (await listarAsistentes(PH, REGISTRO))[0]!.id, ocupado)
    const w = mount(BuscadorMesa, { props: { entidadId: PH, reunionId: REGISTRO, modalidad: 'presencial', exigeSoporte: false }, attachTo: document.body, global: { plugins: [router] } })
    const libre = await buscarBienLibre(w)
    await w.findAll('button').find((b) => b.text().startsWith('Rótulo'))!.trigger('click')
    await campoDe(w, 'Rótulo').setValue(ocupado)
    await w.get('form.campo-rotulo').trigger('submit')
    await flushPromises()
    expect(w.get('[role="alert"]').text()).toContain(ocupado)
    expect(w.emitted('registrado')).toBeUndefined()
    expect((await listarAsistentes(PH, REGISTRO)).some((a) => a.bienes.some((b) => b.codigo === libre.codigo))).toBe(false)
    expect(w.find('.campo-rotulo').exists()).toBe(true)
    expect(campoDe(w, 'Rótulo').element.value).toBe('')
    w.unmount()
  })

  it('el rótulo digitado sin ceros y el impreso con ceros son el mismo: el segundo se rechaza', async () => {
    const w = mount(BuscadorMesa, { props: { entidadId: PH, reunionId: REGISTRO, modalidad: 'presencial', exigeSoporte: false }, attachTo: document.body, global: { plugins: [router] } })
    await asignarRotulo(PH, REGISTRO, (await listarAsistentes(PH, REGISTRO))[0]!.id, '0002')
    expect((await listarAsistentes(PH, REGISTRO))[0]!.rotulo).toBe('2')
    const libre = await buscarBienLibre(w)
    await w.findAll('button').find((b) => b.text().startsWith('Rótulo'))!.trigger('click')
    await campoDe(w, 'Rótulo').setValue('2')
    await w.get('form.campo-rotulo').trigger('submit')
    await flushPromises()
    expect(w.get('[role="alert"]').text()).toContain('ya lo tiene otro asistente')
    expect((await listarAsistentes(PH, REGISTRO)).some((a) => a.bienes.some((b) => b.codigo === libre.codigo))).toBe(false)
    w.unmount()
  })

  it('Escape cierra el campo del rótulo y regresa a la búsqueda', async () => {
    const w = mount(BuscadorMesa, { props: { entidadId: PH, reunionId: REGISTRO, modalidad: 'presencial', exigeSoporte: false }, attachTo: document.body, global: { plugins: [router] } })
    await buscarBienLibre(w)
    await w.findAll('button').find((b) => b.text().startsWith('Rótulo'))!.trigger('click')
    await campoDe(w, 'Rótulo').trigger('keydown', { key: 'Escape' })
    expect(w.find('.campo-rotulo').exists()).toBe(false)
    expect(document.activeElement).toBe(campoDe(w, 'Buscar en el padrón').element)
    w.unmount()
  })

  it('«Con poder» también registra con el rótulo leído al dar Enter', async () => {
    const w = mount(BuscadorMesa, { props: { entidadId: PH, reunionId: REGISTRO, modalidad: 'presencial', exigeSoporte: false }, attachTo: document.body, global: { plugins: [router] } })
    const libre = await buscarBienLibre(w)
    await w.findAll('button').find((b) => b.text().startsWith('Con poder'))!.trigger('click')
    await campoDe(w, 'Nombre del apoderado').setValue('Ana Apoderada')
    await campoDe(w, 'Documento del apoderado').setValue('1012345678')
    await w.get('#formulario-poder input[type="checkbox"]').setValue(true) // la asamblea de la demo exige soporte: llegó en físico
    await w.findAll('#formulario-poder button').find((b) => b.text().startsWith('Rótulo'))!.trigger('click')
    await flushPromises()
    const campo = campoDe(w, 'Rótulo del apoderado')
    expect(document.activeElement).toBe(campo.element)
    await campo.setValue('R-0902')
    await campo.trigger('keydown', { key: 'Enter' })
    await vi.waitFor(() => expect(w.emitted('registrado')).toHaveLength(1))

    const asistente = (await listarAsistentes(PH, REGISTRO)).find((a) => a.bienes.some((b) => b.codigo === libre.codigo))!
    expect(asistente.rotulo).toBe('R-0902')
    expect(asistente.bienes.find((b) => b.codigo === libre.codigo)!.calidad).toBe('apoderado')
    w.unmount()
  })

  it('«Con poder» sin nombre ni documento no registra aunque se lea el rótulo', async () => {
    const w = mount(BuscadorMesa, { props: { entidadId: PH, reunionId: REGISTRO, modalidad: 'presencial', exigeSoporte: false }, attachTo: document.body, global: { plugins: [router] } })
    await buscarBienLibre(w)
    await w.findAll('button').find((b) => b.text().startsWith('Con poder'))!.trigger('click')
    await w.findAll('#formulario-poder button').find((b) => b.text().startsWith('Rótulo'))!.trigger('click')
    const campo = campoDe(w, 'Rótulo del apoderado')
    await campo.setValue('R-0903')
    await campo.trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(document.body.textContent).toContain('Escriba el nombre y el documento del apoderado.')
    expect(w.emitted('registrado')).toBeUndefined()
    w.unmount()
  })

  it('al buscar un bien con registro adelantado, el buscador lo muestra y pide aprobarlo en la sala', async () => {
    const { bienesDemo } = await import('@/mocks/unidades')
    const pendiente = (await listarAutorregistros(PH, REGISTRO)).find((f) => f.documento_coincide)!
    const w = mount(BuscadorMesa, { props: { entidadId: PH, reunionId: REGISTRO, modalidad: 'mixta', exigeSoporte: false }, global: { plugins: [router] } })
    await campoDe(w, 'Buscar en el padrón').setValue(bienesDemo().find((b) => b.codigo === pendiente.codigo_bien)!.codigo)
    await vi.waitFor(async () => {
      await flushPromises()
      expect(w.text()).toContain('Registro adelantado')
    })
    expect(w.text()).toContain(pendiente.nombre)
    expect(w.findAll('button').some((b) => b.text().startsWith('Registrar a '))).toBe(false)
    await w.findAll('button').find((b) => b.text().startsWith('Aprobar en la sala'))!.trigger('click')
    expect(w.emitted('aprobarPendiente')![0]).toEqual([pendiente.id, true])
    w.unmount()
  })

  it('en una presencial el resultado solo ofrece aprobar en la sala', async () => {
    const pendiente = (await listarAutorregistros(PH, REGISTRO))[0]!
    const w = mount(BuscadorMesa, { props: { entidadId: PH, reunionId: REGISTRO, modalidad: 'presencial', exigeSoporte: false }, global: { plugins: [router] } })
    await campoDe(w, 'Buscar en el padrón').setValue(pendiente.codigo_bien)
    await vi.waitFor(async () => {
      await flushPromises()
      expect(w.text()).toContain('Registro adelantado')
    })
    const textos = w.findAll('button').map((b) => b.text())
    expect(textos.some((t) => t.startsWith('Aprobar en la sala'))).toBe(true)
    expect(textos.some((t) => t.startsWith('Aprobar el registro') || t.startsWith('Aprobar (se conecta)'))).toBe(false)
    w.unmount()
  })

  it('enfocar deja el cursor en el campo de búsqueda', async () => {
    const w = mount(BuscadorMesa, { props: { entidadId: PH, reunionId: REGISTRO, modalidad: 'presencial', exigeSoporte: false }, attachTo: document.body, global: { plugins: [router] } })
    ;(w.vm as unknown as { enfocar: () => void }).enfocar()
    expect(document.activeElement).toBe(campoDe(w, 'Buscar en el padrón').element)
    w.unmount()
  })

  it('con el teclado, Flecha abajo pasa del campo al primer resultado y Escape regresa', async () => {
    const pendiente = (await listarAutorregistros(PH, REGISTRO))[0]!
    const w = mount(BuscadorMesa, { props: { entidadId: PH, reunionId: REGISTRO, modalidad: 'presencial', exigeSoporte: false }, attachTo: document.body, global: { plugins: [router] } })
    const campo = campoDe(w, 'Buscar en el padrón')
    await campo.setValue(pendiente.codigo_bien)
    await vi.waitFor(async () => {
      await flushPromises()
      expect(w.text()).toContain('Registro adelantado')
    })
    campo.element.focus()
    await campo.trigger('keydown', { key: 'ArrowDown' })
    const primero = w.get('ul[aria-label="Coincidencias en el padrón"] button')
    expect(document.activeElement).toBe(primero.element)
    await primero.trigger('keydown', { key: 'Escape' })
    expect(document.activeElement).toBe(campo.element)
    w.unmount()
  })

  it('el resultado con registro adelantado ofrece corregir sus datos', async () => {
    const pendiente = (await listarAutorregistros(PH, REGISTRO))[0]!
    const w = mount(BuscadorMesa, { props: { entidadId: PH, reunionId: REGISTRO, modalidad: 'presencial', exigeSoporte: false }, global: { plugins: [router] } })
    await campoDe(w, 'Buscar en el padrón').setValue(pendiente.codigo_bien)
    await vi.waitFor(async () => {
      await flushPromises()
      expect(w.text()).toContain('Registro adelantado')
    })
    await w.findAll('button').find((b) => b.text().startsWith('Corregir datos'))!.trigger('click')
    expect(w.emitted('corregirPendiente')![0]).toEqual([pendiente.id])
    w.unmount()
  })

  it('corregir desde la búsqueda abre el formulario con lo que escribió la persona', async () => {
    const pendiente = (await listarAutorregistros(PH, REGISTRO))[0]!
    const w = mount(RegistrosPorValidar, { props: { entidadId: PH, reunionId: REGISTRO, modalidad: 'mixta', exigeSoporte: true, registroAbierto: true }, global: { plugins: [router] } })
    await flushPromises()
    await (w.vm as unknown as { corregirPorId: (id: string) => Promise<void> }).corregirPorId(pendiente.id)
    await flushPromises()
    expect(campoDe(w, 'Documento').element.value).toBe(pendiente.documento)
    w.unmount()
  })

  it('el diálogo del poder deja corregir el documento en lugar de aprobar como apoderado', async () => {
    const fila = (await listarAutorregistros(PH, REGISTRO)).find((f) => !f.documento_coincide)!
    const w = mount(RegistrosPorValidar, { props: { entidadId: PH, reunionId: REGISTRO, modalidad: 'mixta', exigeSoporte: false, registroAbierto: true }, global: { plugins: [router] } })
    await flushPromises()
    await (w.vm as unknown as { aprobarPorId: (id: string, enSala: boolean) => Promise<void> }).aprobarPorId(fila.id, true)
    await flushPromises()
    expect(w.text()).toContain(`Aprobar a ${fila.nombre} como apoderado`)
    const corregir = w.findAll('button').filter((b) => b.text() === 'Corregir datos').at(-1)!
    await corregir.trigger('click')
    await flushPromises()
    expect(w.text()).not.toContain(`Aprobar a ${fila.nombre} como apoderado`)
    expect(w.text()).toContain(`Corregir el registro de ${fila.codigo_bien}`)
    expect(campoDe(w, 'Documento').element.value).toBe(fila.documento)
    w.unmount()
  })

  it('aprobar desde la búsqueda deja a la persona presente en la sala y cuenta para el quórum', async () => {
    const pendiente = (await listarAutorregistros(PH, REGISTRO)).find((f) => f.documento_coincide)!
    const w = mount(RegistrosPorValidar, { props: { entidadId: PH, reunionId: REGISTRO, modalidad: 'mixta', exigeSoporte: true, registroAbierto: true }, global: { plugins: [router] } })
    await flushPromises()
    await (w.vm as unknown as { aprobarPorId: (id: string, enSala: boolean) => Promise<void> }).aprobarPorId(pendiente.id, true)
    await vi.waitFor(() => expect(w.emitted('cambio')).toHaveLength(1))
    expect(String(w.emitted('cambio')![0]![0])).toContain('presente en la sala')
    const asistente = (await listarAsistentes(PH, REGISTRO)).find((a) => a.bienes.some((b) => b.codigo === pendiente.codigo_bien))!
    expect(asistente.presente).toBe(true)
    w.unmount()
  })

  it('aprobar un registro que ya no está pendiente avisa en lugar de fallar en silencio', async () => {
    const w = mount(RegistrosPorValidar, { props: { entidadId: PH, reunionId: REGISTRO, modalidad: 'mixta', exigeSoporte: true, registroAbierto: true }, global: { plugins: [router] } })
    await flushPromises()
    await (w.vm as unknown as { aprobarPorId: (id: string, enSala: boolean) => Promise<void> }).aprobarPorId('00000000-0000-0000-0000-000000000000', true)
    expect(w.emitted('fallo')![0]![0]).toContain('ya no está pendiente')
    w.unmount()
  })

  it('los bienes ya registrados no se pueden agregar otra vez', async () => {
    const asistente = (await listarAsistentes(PH, REGISTRO))[1]!
    const w = mount(AgregarBienAsistente, { props: { entidadId: PH, reunionId: REGISTRO, asistente, exigeSoporte: false, abierto: true }, global: { plugins: [router] } })
    await buscarLibre(w, asistente.bienes[0]!.codigo)
    expect(w.text()).toContain('Ya lo tiene')
    expect(w.findAll('button').some((b) => b.text().includes('Con poder'))).toBe(false)
    w.unmount()
  })

  it('registrar de nuevo a la misma persona le suma el bien en lugar de crear otro asistente', async () => {
    const antes = await listarAsistentes(PH, REGISTRO)
    const a = antes[1]!
    const libre = (await buscarEnMesa(PH, REGISTRO, 'T1-')).find((c) => !c.asistente_actual)!
    const r = await registrarAsistente(PH, REGISTRO, { persona_id: a.persona_id, bienes_propios: [libre.bien_privado_id], metodo: 'mesa', enviar_confirmacion: false }, 'k-1')
    expect(r.asistente.id).toBe(a.id)
    const despues = await listarAsistentes(PH, REGISTRO)
    expect(despues).toHaveLength(antes.length)
    expect(despues.find((x) => x.id === a.id)!.bienes).toHaveLength(a.bienes.length + 1)
  })
})

describe('CierreRegistro', () => {
  const REGISTRO = '01930000-0000-7000-8000-000000004003'

  beforeEach(async () => {
    limpiar(false)
    prepararConDemo()
    await useSesion().iniciar('admin', 'x')
    await useEntidad().entrar(PH)
  })

  const boton = (w: ReturnType<typeof mount>, texto: string) => w.findAll('button').find((b) => b.text() === texto)!
  const escribir = async (selector: string, valor: string) => {
    const campo = document.querySelector<HTMLInputElement>(`#formulario-autorizar-registro ${selector}`)!
    campo.value = valor
    campo.dispatchEvent(new Event('input'))
    await flushPromises()
  }
  const enviar = async () => {
    document.querySelector('#formulario-autorizar-registro')!.dispatchEvent(new Event('submit', { cancelable: true }))
    await flushPromises()
  }
  async function montar() {
    const { registro_cerrado_en } = await transicionReunion(PH, REGISTRO, 'cerrar_registro')
    const w = mount(CierreRegistro, { props: { entidadId: PH, reunionId: REGISTRO, cerradoEn: registro_cerrado_en!, autorizacion: null }, attachTo: document.body, global: { plugins: [router] } })
    await flushPromises()
    return w
  }

  it('reabrir pregunta quién autoriza, no reabre sin el nombre y deja la reapertura a la vista', async () => {
    const w = await montar()
    await boton(w, 'Reabrir el registro').trigger('click')
    await flushPromises()
    await enviar()
    expect(document.querySelector('#formulario-autorizar-registro [role="alert"]')?.textContent).toContain('Escriba quién autoriza')
    expect((await detalleReunion(PH, REGISTRO)).reunion.registro_cerrado_en).toBeTruthy()

    await escribir('input', PRESIDENTA.autorizado_por)
    await escribir('textarea', PRESIDENTA.comentario)
    await enviar()
    await vi.waitFor(() => expect(w.emitted('cambio')).toEqual([['Registro reabierto. Autorizó: Ana Ruiz, presidenta.']]))
    expect((await detalleReunion(PH, REGISTRO)).reunion.registro_cerrado_en).toBeNull()
    await w.setProps({ cerradoEn: null })
    await vi.waitFor(() => expect(w.get('ul[aria-label="Reaperturas del registro"]').text()).toContain('autorizó: Ana Ruiz, presidenta · Venía en camino'))
    w.unmount()
  })

  it('autorizar tardíos también pregunta quién y se quita al dejar de autorizar o al cambiar el cierre', async () => {
    const w = await montar()
    const ultima = () => w.emitted('update:autorizacion')!.at(-1)
    await boton(w, 'Autorizar ingreso tardío').trigger('click')
    await flushPromises()
    await escribir('input', PRESIDENTA.autorizado_por)
    await escribir('textarea', PRESIDENTA.comentario)
    await enviar()
    expect(ultima()).toEqual([PRESIDENTA])
    await w.setProps({ autorizacion: PRESIDENTA })
    expect(w.text()).toContain('Ingresos tardíos autorizados por Ana Ruiz, presidenta · Venía en camino')
    expect(w.emitted('cambio')).toBeUndefined()

    await boton(w, 'Dejar de autorizar').trigger('click')
    expect(ultima()).toEqual([null])
    await w.setProps({ autorizacion: PRESIDENTA, cerradoEn: null })
    expect(ultima()).toEqual([null])
    w.unmount()
  })
})

describe('ActaView: autorizaciones con el registro cerrado', () => {
  it('lista quién autorizó la reapertura', async () => {
    // La instalada de la demo ya tiene quórum.
    const REGISTRO = '01930000-0000-7000-8000-000000004004'
    limpiar(false)
    prepararConDemo()
    await useSesion().iniciar('admin', 'x')
    await useEntidad().entrar(PH)
    await transicionReunion(PH, REGISTRO, 'cerrar_registro')
    await transicionReunion(PH, REGISTRO, 'reabrir_registro', undefined, PRESIDENTA)
    await transicionReunion(PH, REGISTRO, 'cerrar')
    const rutas = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:accion/:id?', name: 'modulo', component: ActaView }] })
    await rutas.push(`/acta/${REGISTRO}`)
    const w = mount(ActaView, { global: { plugins: [rutas] } })
    await vi.waitFor(() => {
      const lista = w.get('ul[aria-label="Autorizaciones con el registro cerrado"]').text()
      expect(lista).toContain('Reapertura del registro')
      expect(lista).toContain('Autorizó: Ana Ruiz, presidenta · Venía en camino')
    })
    w.unmount()
  })
})

describe('ListaAsistentes: ingreso tardío', () => {
  const REGISTRO = '01930000-0000-7000-8000-000000004003'

  beforeEach(async () => {
    limpiar(false)
    prepararConDemo()
    await useSesion().iniciar('admin', 'x')
  })

  it('envía la confirmación de WhatsApp al número que se escriba y muestra el error del servidor', async () => {
    const [c] = await buscarEnMesa(PH, REGISTRO, 'T1-401')
    const { asistente: a } = await registrarAsistente(PH, REGISTRO, { persona_id: c!.representante_persona_id, bienes_propios: [c!.bien_privado_id] }, 'k-wa')
    const w = mount(ListaAsistentes, { props: { entidadId: PH, reunionId: REGISTRO, asistentes: await listarAsistentes(PH, REGISTRO) }, attachTo: document.body, global: { plugins: [router] } })
    await w.findAll('button').find((b) => b.text().includes(`WhatsApp a ${a.nombre}`))!.trigger('click')
    await flushPromises()
    const campo = () => document.querySelector<HTMLInputElement>('#formulario-whatsapp input')!
    const enviar = async (numero: string) => {
      campo().value = numero
      campo().dispatchEvent(new Event('input'))
      await flushPromises()
      document.querySelector('#formulario-whatsapp')!.dispatchEvent(new Event('submit', { cancelable: true }))
      await flushPromises()
    }
    await enviar('12')
    expect(document.querySelector('#formulario-whatsapp [role="alert"]')).not.toBeNull()
    expect(w.emitted('cambio')).toBeUndefined()

    conRespuesta('POST', /\/confirmacion$/, () => Response.json({ error: { codigo: 'validacion', mensaje: 'no hay línea de WhatsApp activa' } }, { status: 422 }))
    await enviar('3009998877')
    await vi.waitFor(() => expect(document.querySelector('#formulario-whatsapp [role="alert"]')?.textContent).toContain('línea de WhatsApp'))

    conRespuesta('POST', /^$/, () => new Response())
    await enviar('3009998877')
    await vi.waitFor(() => expect(w.emitted('cambio')?.[0]?.[0]).toContain('Confirmación de WhatsApp en camino'))
    expect((await listarAsistentes(PH, REGISTRO)).find((x) => x.id === a.id)?.telefono).toBe('3009998877')
    w.unmount()
  })

  it('ofrece las acciones con su nombre completo, oculta el WhatsApp ya confirmado y avisa si el filtro no encuentra', async () => {
    const [base] = await listarAsistentes(PH, REGISTRO)
    const a = { ...base!, presente: true, telefono: null, whatsapp_confirmado: false }
    const w = mount(ListaAsistentes, { props: { entidadId: PH, reunionId: REGISTRO, asistentes: [a] }, global: { plugins: [router] } })
    const acciones = () => w.get('[role="group"]').findAll('button').map((b) => b.text())
    expect(acciones()).toEqual([`Agregar inmueble a ${a.nombre}`, `Rótulo de ${a.nombre}`, `Enviar WhatsApp a ${a.nombre}`, `Salida de ${a.nombre}`])
    await w.setProps({ asistentes: [{ ...a, presente: false, whatsapp_confirmado: true }] })
    expect(acciones()).toEqual([`Agregar inmueble a ${a.nombre}`, `Rótulo de ${a.nombre}`, `Reingreso de ${a.nombre}`])
    await w.setProps({ registroCerrado: true, autorizacionTardio: PRESIDENTA })
    expect(acciones()).toEqual([`Rótulo de ${a.nombre}`, `Reingreso de ${a.nombre}`])
    await w.get('input[type="search"]').setValue('no existe')
    expect(w.text()).toContain('Ningún asistente coincide')
    w.unmount()
  })

  it('marca al tardío con quien lo autorizó y el reingreso de un prerregistrado pide la autorización', async () => {
    await transicionReunion(PH, REGISTRO, 'cerrar_registro')
    const [c] = await buscarEnMesa(PH, REGISTRO, 'T1-401')
    await registrarAsistente(PH, REGISTRO, { persona_id: c!.representante_persona_id, bienes_propios: [c!.bien_privado_id], autorizacion_tardio: PRESIDENTA }, 'k-lt')
    const w = mount(ListaAsistentes, { props: { entidadId: PH, reunionId: REGISTRO, asistentes: await listarAsistentes(PH, REGISTRO) }, global: { plugins: [router] } })
    expect(w.text()).toContain('Tardío')
    expect(w.text()).toContain('autorizó: Ana Ruiz, presidenta · Venía en camino')
    w.unmount()
  })

  it('un prerregistrado que nunca entró no reingresa con el registro cerrado sin autorización, y con ella queda como tardío', async () => {
    // Un remoto aprobado queda prerregistrado, sin presencia: nunca entró al quórum.
    const pendiente = (await listarAutorregistros(PH, REGISTRO)).find((f) => f.estado === 'pendiente' && f.documento_coincide)!
    const previo = (await aprobarAutorregistro(PH, REGISTRO, pendiente.id, null)).asistente
    await transicionReunion(PH, REGISTRO, 'cerrar_registro')
    const lista = await listarAsistentes(PH, REGISTRO)
    expect(lista.find((x) => x.id === previo.id)).toMatchObject({ presente: false, metodo: 'prerregistro' })
    const sin = mount(ListaAsistentes, { props: { entidadId: PH, reunionId: REGISTRO, asistentes: lista }, global: { plugins: [router] } })
    await sin.findAll('button').find((b) => b.text().startsWith(`Reingreso de ${previo.nombre}`))!.trigger('click')
    await flushPromises()
    expect(sin.get('[role="alert"]').text()).toContain('registro está cerrado')
    sin.unmount()

    const con = mount(ListaAsistentes, { props: { entidadId: PH, reunionId: REGISTRO, asistentes: lista, autorizacionTardio: PRESIDENTA }, global: { plugins: [router] } })
    await con.findAll('button').find((b) => b.text().startsWith(`Reingreso de ${previo.nombre}`))!.trigger('click')
    await vi.waitFor(() => expect(con.emitted('cambio')).toHaveLength(1))
    expect((await listarAsistentes(PH, REGISTRO)).find((x) => x.id === previo.id)?.tardio_en).toBeTruthy()
    con.unmount()
  })
})

describe('Videos de la proyección', () => {
  const REGISTRO = '01930000-0000-7000-8000-000000004003'

  beforeEach(async () => {
    limpiar(false)
    prepararConDemo()
    await useSesion().iniciar('admin', 'x')
  })

  it('el administrador agrega por dirección, ve la lista y quita; una dirección mala muestra el error', async () => {
    const w = mount(VideosProyeccion, { props: { entidadId: PH, reunionId: REGISTRO, editable: true }, global: { plugins: [router] } })
    await flushPromises()
    expect(w.text()).toContain('Sin videos')

    await campoDe(w, 'O la dirección del video (https://…)').setValue('javascript:alert(1)')
    await w.get('form[aria-label="Agregar un video por dirección"]').trigger('submit')
    await flushPromises()
    expect(w.get('[role="alert"]').text()).toContain('http')

    await campoDe(w, 'Título del video (opcional)').setValue('Cómo votar')
    await campoDe(w, 'O la dirección del video (https://…)').setValue('https://medios.ph.co/votar.mp4')
    await w.get('form[aria-label="Agregar un video por dirección"]').trigger('submit')
    await vi.waitFor(() => expect(w.get('ul[aria-label="Videos de la proyección"]').text()).toContain('Cómo votar'))
    expect(w.text()).toContain('https://medios.ph.co/votar.mp4')

    await w.findAll('button').find((b) => b.text().startsWith('Quitar'))!.trigger('click')
    await vi.waitFor(() => expect(w.text()).toContain('Sin videos'))
    w.unmount()
  })

  it('con cinco videos avisa que la lista está llena y quien solo mira no ve los formularios', async () => {
    for (let i = 0; i < 5; i++) await agregarVideoUrl(PH, REGISTRO, `V${i}`, `https://medios.ph.co/${i}.mp4`)
    const llena = mount(VideosProyeccion, { props: { entidadId: PH, reunionId: REGISTRO, editable: true }, global: { plugins: [router] } })
    await flushPromises()
    expect(llena.text()).toContain('La lista está llena')
    expect(llena.find('form[aria-label="Subir un video"]').exists()).toBe(false)
    const lectura = mount(VideosProyeccion, { props: { entidadId: PH, reunionId: REGISTRO, editable: false }, global: { plugins: [router] } })
    await flushPromises()
    expect(lectura.findAll('button')).toHaveLength(0)
    llena.unmount()
    lectura.unmount()
  })

  it('la pantalla repite en bucle los videos y salta el que no carga; sin videos no dibuja nada', async () => {
    const vacio = mount(VideosEnBucle, { props: { entidadId: PH, reunionId: REGISTRO }, global: { plugins: [router] } })
    await flushPromises()
    expect(vacio.find('video').exists()).toBe(false)
    vacio.unmount()

    await agregarVideoUrl(PH, REGISTRO, 'Bienvenida', 'https://medios.ph.co/1.mp4')
    await agregarVideoUrl(PH, REGISTRO, 'Cómo votar', 'https://medios.ph.co/2.mp4')
    const w = mount(VideosEnBucle, { props: { entidadId: PH, reunionId: REGISTRO }, global: { plugins: [router] } })
    await vi.waitFor(() => expect(w.find('video').exists()).toBe(true))
    const video = () => w.get('video')
    expect(video().attributes('src')).toBe('https://medios.ph.co/1.mp4')
    expect(video().attributes('loop')).toBeUndefined()

    // Al terminar uno sigue el otro, y tras el último vuelve al primero.
    await video().trigger('ended')
    expect(video().attributes('src')).toBe('https://medios.ph.co/2.mp4')
    await video().trigger('ended')
    expect(video().attributes('src')).toBe('https://medios.ph.co/1.mp4')

    // Un video roto se saca de la lista y queda uno solo, que se repite.
    await video().trigger('error')
    expect(video().attributes('src')).toBe('https://medios.ph.co/2.mp4')
    expect(video().attributes('loop')).toBeDefined()

    // El sonido se activa con el botón (el navegador no deja el autoplay con sonido).
    const boton = w.findAll('button').find((b) => b.text() === 'Activar el sonido')!
    await boton.trigger('click')
    expect(w.text()).toContain('Silenciar')
    w.unmount()
  })

  it('un video del servidor se descarga completo y se reproduce desde un blob que se libera al salir', async () => {
    const crear = vi.fn(() => 'blob:video-1')
    const liberar = vi.fn()
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: crear, revokeObjectURL: liberar }))
    const bytes = new Blob([new Uint8Array([0, 0, 0, 24])], { type: 'video/mp4' })
    vi.stubGlobal('fetch', vi.fn(async () => new Response(bytes, { status: 200 })))
    const { subirVideo } = await import('@/modulos/asambleas/api')
    await subirVideo(PH, REGISTRO, new File([bytes], 'a.mp4'), 'Del servidor')

    const w = mount(VideosEnBucle, { props: { entidadId: PH, reunionId: REGISTRO }, global: { plugins: [router] } })
    await vi.waitFor(() => expect(w.find('video').exists()).toBe(true))
    expect(w.get('video').attributes('src')).toBe('blob:video-1')
    expect(crear).toHaveBeenCalledOnce()
    w.unmount()
    expect(liberar).toHaveBeenCalledWith('blob:video-1')
    vi.unstubAllGlobals()
  })
})

describe('ImprimirRotulos sin prefijo', () => {
  beforeEach(async () => {
    limpiar(false)
    prepararConDemo()
    await useSesion().iniciar('admin', 'x')
  })

  it('no pide prefijo: los rótulos son solo números', async () => {
    const w = mount(ImprimirRotulos, { props: { entidadId: PH, reunionId: '01930000-0000-7000-8000-000000004004', abierto: true }, global: { plugins: [router] } })
    await flushPromises()
    expect(w.findAll('label').some((l) => l.text().includes('Prefijo'))).toBe(false)
    w.unmount()
  })
})

describe('OrdenDelDia: reordenar', () => {
  const INSTALADA = '01930000-0000-7000-8000-000000004004'

  beforeEach(async () => {
    limpiar(false)
    prepararConDemo()
    await useSesion().iniciar('admin', 'x')
  })

  it('con la reunión ya convocada se puede reordenar sin editar, y lo tratado no se mueve', async () => {
    const { puntos } = await detalleReunion(PH, INSTALADA)
    const w = mount(OrdenDelDia, { props: { entidadId: PH, reunionId: INSTALADA, puntos, editable: false, reordenable: true }, global: { plugins: [router] } })
    const botones = w.findAll('button').map((b) => b.text())
    // Solo el punto pendiente («Proposiciones») ofrece Subir y Bajar; ninguno se puede editar ni quitar.
    expect(botones.filter((t) => t.startsWith('Subir'))).toHaveLength(1)
    expect(botones.some((t) => t.includes('Quitar') || t.includes('Editar'))).toBe(false)
    expect(w.findAll('li[draggable="true"]')).toHaveLength(1)
    w.unmount()
  })

  it('sin permiso de reordenar no ofrece botones ni arrastrar', async () => {
    const { puntos } = await detalleReunion(PH, INSTALADA)
    const w = mount(OrdenDelDia, { props: { entidadId: PH, reunionId: INSTALADA, puntos, editable: false }, global: { plugins: [router] } })
    expect(w.findAll('li[draggable="true"]')).toHaveLength(0)
    expect(w.findAll('button')).toHaveLength(0)
    w.unmount()
  })
})

describe('SegundaConvocatoria', () => {
  const REGISTRO = '01930000-0000-7000-8000-000000004003'

  beforeEach(async () => {
    limpiar(false)
    prepararConDemo()
    await useSesion().iniciar('admin', 'x')
    await useEntidad().entrar(PH)
  })

  it('muestra la propuesta, deja cambiarla y envía con un solo clic sin crear nada antes', async () => {
    const w = mount(SegundaConvocatoria, { props: { entidadId: PH, reunionId: REGISTRO, modalidad: 'mixta', abierto: false }, global: { plugins: [router] } })
    await w.setProps({ abierto: true })
    await vi.waitFor(async () => {
      await flushPromises()
      expect(w.find('form').exists()).toBe(true)
    })
    // Sin enviar, la primera reunión sigue como estaba.
    expect((await detalleReunion(PH, REGISTRO)).reunion.estado).toBe('en_registro')
    const lugar = w.findAll('label').find((l) => l.text().includes('Lugar'))!.attributes('for')!
    expect(w.get<HTMLInputElement>(`#${lugar}`).element.value).toBe('Salón social')
    await w.get<HTMLInputElement>(`#${lugar}`).setValue('Salón comunal')
    await w.get('form').trigger('submit')
    await vi.waitFor(() => expect(w.emitted('convocada')).toHaveLength(1))
    const res = w.emitted('convocada')![0]![0] as { reunion: { lugar: string; convocatoria: string } }
    expect(res.reunion).toMatchObject({ lugar: 'Salón comunal', convocatoria: 'segunda' })
    expect((await detalleReunion(PH, REGISTRO)).reunion.estado).toBe('cancelada')
    w.unmount()
  })

  it('con una fecha que ya pasó muestra el error y no envía', async () => {
    const w = mount(SegundaConvocatoria, { props: { entidadId: PH, reunionId: REGISTRO, modalidad: 'presencial', abierto: false }, global: { plugins: [router] } })
    await w.setProps({ abierto: true })
    await vi.waitFor(async () => {
      await flushPromises()
      expect(w.find('form').exists()).toBe(true)
    })
    const fecha = w.get<HTMLInputElement>('input[type="datetime-local"]')
    await fecha.setValue('2020-01-01T20:00')
    await w.get('form').trigger('submit')
    await vi.waitFor(() => expect(w.get('[role="alert"]').text()).toContain('ya pasó'))
    expect(w.emitted('convocada')).toBeUndefined()
    w.unmount()
  })
})

describe('CorregirRegistro', () => {
  const REGISTRO = '01930000-0000-7000-8000-000000004003'

  beforeEach(async () => {
    limpiar(false)
    prepararConDemo()
    await useSesion().iniciar('admin', 'x')
  })

  it('parte de lo escrito por la persona y guarda la corrección', async () => {
    const fila = (await listarAutorregistros(PH, REGISTRO)).find((f) => !f.documento_coincide)!
    const w = mount(CorregirRegistro, { props: { entidadId: PH, reunionId: REGISTRO, fila, abierto: false }, global: { plugins: [router] } })
    await w.setProps({ abierto: true })
    await flushPromises()
    const campo = (etiqueta: string) => campoDe(w, etiqueta)
    expect(campo('Documento').element.value).toBe(fila.documento)
    await campo('Documento').setValue('80000021')
    await w.get('form').trigger('submit')
    await vi.waitFor(() => expect(w.emitted('corregido')).toHaveLength(1))
    expect((await listarAutorregistros(PH, REGISTRO)).find((f) => f.id === fila.id)).toMatchObject({ documento: '80000021', documento_coincide: true })
    w.unmount()
  })

  it('no guarda con el nombre vacío y lo explica', async () => {
    const fila = (await listarAutorregistros(PH, REGISTRO))[0]!
    const w = mount(CorregirRegistro, { props: { entidadId: PH, reunionId: REGISTRO, fila, abierto: false }, global: { plugins: [router] } })
    await w.setProps({ abierto: true })
    await flushPromises()
    await campoDe(w, 'Nombre').setValue('')
    await w.get('form').trigger('submit')
    await flushPromises()
    expect(w.text()).toContain('Escriba el nombre')
    expect(w.emitted('corregido')).toBeUndefined()
    w.unmount()
  })
})
