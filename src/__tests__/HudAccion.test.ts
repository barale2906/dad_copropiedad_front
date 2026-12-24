import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { describe, expect, it } from 'vitest'
import { ACCIONES } from '@/hud/acciones'
import HudAccion from '@/hud/componentes/HudAccion.vue'

const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:x(.*)', component: { template: '<i />' } }] })
const global = { plugins: [router] }

describe('HudAccion', () => {
  it('muestra el icono decorativo y el texto, y emite el clic', async () => {
    const w = mount(HudAccion, { props: { icono: 'editar' }, slots: { default: 'Editar' }, global })
    expect(w.get('button').attributes('type')).toBe('button')
    expect(w.get('svg').attributes('aria-hidden')).toBe('true')
    expect(w.text()).toBe('Editar')
    await w.trigger('click')
    expect(w.emitted('click')).toHaveLength(1)
  })

  it('toma el tono del catálogo y resalta la acción principal', () => {
    expect(mount(HudAccion, { props: { icono: 'rechazar' }, global }).classes()).toContain(ACCIONES.rechazar.tono)
    expect(mount(HudAccion, { props: { icono: 'aprobar', principal: true }, global }).classes()).toContain('principal')
    expect(mount(HudAccion, { props: { icono: 'aprobar' }, global }).classes()).toEqual(['hud-accion'])
  })

  it('se bloquea mientras carga o si está deshabilitada', () => {
    const cargando = mount(HudAccion, { props: { icono: 'ver', cargando: true }, global }).get('button')
    expect(cargando.attributes()).toMatchObject({ disabled: '', 'aria-busy': 'true' })
    expect(mount(HudAccion, { props: { icono: 'ver', deshabilitado: true }, global }).get('button').attributes('disabled')).toBe('')
  })

  it('con destino es un enlace y admite un icono propio', () => {
    const w = mount(HudAccion, { props: { icono: { template: '<svg class="propio" />' }, a: '/detalle' }, slots: { default: 'Abrir' }, global })
    expect(w.get('a').attributes('href')).toBe('/detalle')
    expect(w.find('svg.propio').exists()).toBe(true)
  })
})
