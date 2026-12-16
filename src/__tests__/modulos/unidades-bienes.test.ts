import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { limpiar } from '@/api/tokens'
import * as u from '@/modulos/unidades/api'
import BienesView from '@/modulos/unidades/vistas/BienesView.vue'
import CambiosCensoView from '@/modulos/unidades/vistas/CambiosCensoView.vue'
import ImportarView from '@/modulos/unidades/vistas/ImportarView.vue'
import { useEntidad } from '@/stores/entidad'
import { useSesion } from '@/stores/sesion'
import { prepararConDemo } from '../ayudantes'

const PH = '01930000-0000-7000-8000-000000000001'
const T1_101 = '01930000-0000-7000-8000-000000007001'

beforeEach(async () => {
  limpiar(false)
  setActivePinia(createPinia())
  prepararConDemo()
  await useSesion().iniciar('admin', 'x')
  await useEntidad().entrar(PH)
})

async function montar(componente: typeof BienesView, ruta: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: componente },
      { path: '/e/:entidadId/:seccion/:accion?/:id?', name: 'modulo', component: componente },
    ],
  })
  await router.push(`/e/${PH}/unidades/${ruta}`)
  const w = mount(componente, { global: { plugins: [router] }, attachTo: document.body })
  await flushPromises()
  return w
}

const enlaces = (w: Awaited<ReturnType<typeof montar>>) => w.findAll('ul.tarjetas a')

describe('bienes privados con su propietario', () => {
  it('cada tarjeta muestra nombre, teléfono y correo, y se busca por cualquiera de ellos', async () => {
    const w = await montar(BienesView, 'bienes')
    const primera = enlaces(w)[0]!.text()
    expect(primera).toContain('Titular T1-101')
    expect(primera).toContain('300 100 0000')
    expect(primera).toContain('titular.t1-101@correo.co')

    const campo = w.get<HTMLInputElement>('input[type="search"]')
    for (const texto of ['titular t1-103', 'titular.t1-103@', '300 100 0005']) {
      await campo.setValue(texto)
      expect(
        enlaces(w).map((a) => a.find('strong').text()),
        texto,
      ).toEqual(['T1-103'])
    }
    await campo.setValue('nadie')
    expect(w.text()).toContain('Ningún bien coincide con los filtros.')
    w.unmount()
  })

  it('ofrece aprobar los cambios del censo y abrir los coeficientes', async () => {
    const w = await montar(BienesView, 'bienes')
    const destino = (texto: string) =>
      w
        .findAll('a')
        .find((a) => a.text() === texto)
        ?.attributes('href')
    expect(destino('Aprobar cambios del censo')).toBe(`/e/${PH}/unidades/cambios-censo`)
    expect(destino('Coeficientes')).toBe(`/e/${PH}/unidades/coeficientes`)
    w.unmount()
  })

  it('el detalle muestra la agrupación y sus propuestas de cambio del censo', async () => {
    const w = await montar(BienesView, `bienes/${T1_101}`)
    await vi.waitFor(() => expect(w.text()).toContain('Apartamento · Torre 1'))
    expect(w.text()).toContain('Agrupación')
    expect(w.findAll('a').some((a) => a.text() === 'Cambios del censo')).toBe(true)
    w.unmount()
  })
})

describe('cambios del censo', () => {
  it('reúne propuestas, campañas y alertas en pestañas', async () => {
    const w = await montar(CambiosCensoView, 'cambios-censo')
    expect(w.findAll('nav a').map((a) => a.text())).toEqual(['Propuestas', 'Campañas', 'Alertas'])
    expect(w.findAll('ul[aria-label="Propuestas pendientes"] > li')).toHaveLength(2)
    w.unmount()
  })
})

describe('importar el censo', () => {
  async function subir(w: Awaited<ReturnType<typeof montar>>, ...filas: string[]) {
    const campo = w.get<HTMLInputElement>('input[type="file"]')
    const archivo = new File(
      [['codigo;nombre;documento;propietario;residente;calidad;principal', ...filas].join('\n')],
      'c.csv',
    )
    Object.defineProperty(campo.element, 'files', { value: [archivo], configurable: true })
    await campo.trigger('change')
    await w.get('form').trigger('submit')
    await vi.waitFor(() => expect(w.text()).toContain('filas son válidas'))
    await flushPromises()
  }

  it('explica las columnas y registra residentes tras la vista previa', async () => {
    const w = await montar(ImportarView, 'importar?vista=censo')
    for (const columna of ['propietario', 'residente', 'calidad', 'principal'])
      expect(w.text()).toContain(columna)
    await subir(w, 'T1-104;Eva;333;no;si;familiar;si')
    expect(w.text()).toContain('Se agregarán 0 propietarios y 1 residentes en 1 bienes.')
    await w
      .findAll('button')
      .find((b) => b.text() === 'Registrar el censo')!
      .trigger('click')
    await vi.waitFor(() =>
      expect(w.text()).toContain('Listo: se registraron 0 propietarios y 1 residentes'),
    )
    expect((await u.residencias(PH)).some((r) => r.persona.nombre === 'Eva')).toBe(true)
    w.unmount()
  })

  it('con errores no deja confirmar', async () => {
    const w = await montar(ImportarView, 'importar?vista=censo')
    await subir(w, 'ZZ-1;Eva;333;no;si;familiar;si')
    expect(w.text()).toContain('No existe un bien privado activo con ese código.')
    expect(
      w
        .findAll('button')
        .find((b) => b.text() === 'Registrar el censo')!
        .attributes('disabled'),
    ).toBeDefined()
    w.unmount()
  })
})
