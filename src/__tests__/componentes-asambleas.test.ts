import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Escrutinio } from '@/api/tipos'
import { limpiar } from '@/api/tokens'
import EscrutinioPregunta from '@/hud/componentes/EscrutinioPregunta.vue'
import HudPasos from '@/hud/componentes/HudPasos.vue'
import LectorQr from '@/hud/componentes/LectorQr.vue'
import MedidorQuorum from '@/hud/componentes/MedidorQuorum.vue'
import EditorPregunta from '@/modulos/asambleas/componentes/EditorPregunta.vue'
import AgregarBienAsistente from '@/modulos/asambleas/componentes/AgregarBienAsistente.vue'
import ImprimirRotulos from '@/modulos/asambleas/componentes/ImprimirRotulos.vue'
import { asistentes as listarAsistentes, buscarEnMesa, registrarAsistente } from '@/modulos/asambleas/api'
import PanelConvocada from '@/modulos/asambleas/componentes/PanelConvocada.vue'
import { useSesion } from '@/stores/sesion'
import { compararCodigos } from '@/formato/codigos'
import { prepararConDemo } from './ayudantes'

const PH = '01930000-0000-7000-8000-000000000001'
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
    expect(opciones).toHaveLength(2)
    expect(opciones[0]?.text()).toContain('60,00 %')
    expect(opciones[0]?.text()).toContain('12 unidades · alcanza la mayoría · en la otra base no la alcanzaría')
    expect(opciones[0]?.classes()).toContain('ganadora')
    expect(opciones[0]?.get('.relleno').attributes('style')).toContain('width: 60%')
    expect(w.text()).toContain('Votaron 16 de 20 bienes habilitados (80,0 % del coeficiente)')
    expect(w.text()).not.toContain('reservada')
  })

  it('reservada y abierta: aclara que solo hay totales y que el resultado es parcial', () => {
    const w = mount(EscrutinioPregunta, { props: { escrutinio: base, reservada: true, abierta: true, etiqueta: 'Parcial' } })
    expect(w.text()).toContain('Votación abierta: resultado parcial')
    expect(w.text()).toContain('Votación reservada: solo se publican los totales.')
    expect(w.find('ul[aria-label="Parcial"]').exists()).toBe(true)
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
    expect(w.text()).toContain('30,000000 % del coeficiente · alcanza la mayoría')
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
    await w.get('input[type="checkbox"]').setValue(false)
    await w.get('form').trigger('submit')
    expect(w.emitted('guardar')?.[0]?.[0]).toMatchObject({ enunciado: '¿Aprueba el presupuesto?', tipo: 'si_no', con_abstencion: false })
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
    const w = mount(PanelConvocada, { props: { entidadId: PH, reunionId: '01930000-0000-7000-8000-000000004002', moraEditable: false }, global: { plugins: [router] } })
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
    const w = mount(PanelConvocada, { props: { entidadId: PH, reunionId: '01930000-0000-7000-8000-000000004002', moraEditable: false, reenviable: true }, global: { plugins: [router] } })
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
    const w = mount(AgregarBienAsistente, { props: { entidadId: PH, reunionId: REGISTRO, asistente, exigeSoporte: false, abierto: true }, global: { plugins: [router] } })
    await buscarLibre(w, libre.codigo)
    const poder = w.findAll('button').find((b) => b.text().includes('Con poder'))!
    await poder.trigger('click')
    expect(w.text()).toContain('se agrega con poder')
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
