import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { TableroReunion } from '@/api/tipos'
import { limpiar } from '@/api/tokens'
import * as a from '@/modulos/asambleas/api'
import PreguntasReunion from '@/modulos/asambleas/componentes/PreguntasReunion.vue'
import { avisoAlAbrir } from '@/modulos/asambleas/reglas'
import VotoPresencialView from '@/modulos/asambleas/vistas/VotoPresencialView.vue'
import { useEntidad } from '@/stores/entidad'
import { useSesion } from '@/stores/sesion'
import { conRespuesta, prepararConDemo } from './ayudantes'

const PH = '01930000-0000-7000-8000-000000000001'
const REUNION = '01930000-0000-7000-8000-000000004004'
const CODIGOS = ['V-1', 'V-2', 'V-3']

async function esperar(prueba: () => void) {
  await vi.waitFor(async () => {
    await flushPromises()
    prueba()
  })
}

beforeEach(async () => {
  limpiar(false)
  prepararConDemo()
  await useSesion().iniciar('admin', 'x')
  await useEntidad().entrar(PH)
})

/** Una pregunta de sí o no recién abierta y tres asistentes presentes con rótulo. */
async function preparar() {
  const nueva = (await a.preguntas(PH, REUNION)).find((p) => p.estado === 'borrador' && p.max_selecciones === 1)!
  await a.cambiarPregunta(PH, REUNION, nueva.id, 'abrir')
  const presentes = (await a.asistentes(PH, REUNION)).filter((x) => x.presente && x.bienes.some((b) => !b.moroso)).slice(0, CODIGOS.length)
  for (const [i, x] of presentes.entries()) await a.asignarRotulo(PH, REUNION, x.id, CODIGOS[i]!)
  return nueva
}

async function montar(query: Record<string, string>) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/e/:entidadId/:modulo/:accion?/:id?', name: 'modulo', component: { template: '<div />' } }],
  })
  await router.push({ path: `/e/${PH}/asambleas/voto-presencial/${REUNION}`, query })
  const w = mount(VotoPresencialView, { attachTo: document.body, global: { plugins: [router] } })
  return w
}

describe('voto presencial por rótulo', () => {
  it('llega con la opción elegida y no pierde las lecturas que llegan más rápido que la red', async () => {
    const p = await preparar()
    const opcion = p.opciones[0]!
    const w = await montar({ pregunta: p.id, modo: 'rotulo', opcion: opcion.id })
    await esperar(() => expect(w.text()).toContain(`Cada rótulo que pase vota: ${opcion.texto}`))
    const campo = w.get<HTMLInputElement>('.lector-qr input')
    expect(document.activeElement).toBe(campo.element)

    // Sin esperar la respuesta entre una lectura y la siguiente.
    for (const c of CODIGOS) {
      await campo.setValue(c)
      await w.get('.lector-qr form').trigger('submit')
    }
    const votantes = async () => (await a.tablero(PH, REUNION) as TableroReunion).preguntas_abiertas.find((x) => x.pregunta.id === p.id)!.escrutinio.opciones.find((o) => o.opcion_id === opcion.id)!.votos.unidades
    const esperados = (await a.asistentes(PH, REUNION)).filter((x) => CODIGOS.includes(x.rotulo ?? '')).flatMap((x) => x.bienes.filter((b) => !b.moroso)).length
    await vi.waitFor(async () => expect(await votantes()).toBe(esperados))
    await esperar(() => expect(w.get('.opcion[aria-pressed="true"]').text()).toContain(`${esperados} unidades`))
    w.unmount()
  })

  it('dice qué rótulo no quedó registrado cuando falla', async () => {
    const p = await preparar()
    const w = await montar({ pregunta: p.id, modo: 'rotulo', opcion: p.opciones[0]!.id })
    await esperar(() => expect(w.find('.lector-qr').exists()).toBe(true))
    conRespuesta('POST', /\/votos$/, () => new Response(null, { status: 500 }))
    await w.get('.lector-qr input').setValue('V-1')
    await w.get('.lector-qr form').trigger('submit')
    await esperar(() => expect(w.get('[role="status"]').text()).toContain('Rótulo V-1: NO se registró.'))
    w.unmount()
  })
})

describe('registrar votos desde la conducción', () => {
  it('cada opción de la pregunta abierta enlaza a pasar sus rótulos', async () => {
    const p = await preparar()
    const { reunion, preguntas_abiertas } = await a.tablero(PH, REUNION)
    const votos = vi.fn(() => ({ path: '/' }))
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div />' } }] })
    const w = mount(PreguntasReunion, { props: { entidadId: PH, reunion, enVivo: preguntas_abiertas, votos }, global: { plugins: [router] } })
    await esperar(() => expect(w.find(`[aria-label="Registrar votos de «${p.enunciado}»"]`).exists()).toBe(true))
    const grupo = w.get(`[aria-label="Registrar votos de «${p.enunciado}»"]`)
    for (const o of p.opciones) {
      expect(grupo.text()).toContain(`Pasar rótulos por ${o.texto}`)
      expect(votos).toHaveBeenCalledWith(expect.objectContaining({ id: p.id }), o.id)
    }
  })
})

describe('avisoAlAbrir', () => {
  it('no dice que se avisó por WhatsApp si nadie lo confirmó', () => {
    expect(avisoAlAbrir([{ presente: true, whatsapp_confirmado: false }, { presente: false, whatsapp_confirmado: true }])).toContain('Ningún presente ha confirmado WhatsApp')
    expect(avisoAlAbrir([{ presente: true, whatsapp_confirmado: true }, { presente: true, whatsapp_confirmado: false }])).toContain('Confirmaron WhatsApp 1 de 2 presentes')
  })
})
