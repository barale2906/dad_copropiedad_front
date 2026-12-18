import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { olvidarCredencial } from '@/api/credencial-externa'
import { limpiar } from '@/api/tokens'
import EnlaceNoValido from '@/pantallas/publicas/EnlaceNoValido.vue'
import MarcoPublico from '@/pantallas/publicas/MarcoPublico.vue'
import PapeletaView from '@/pantallas/publicas/PapeletaView.vue'
import RegistroAsambleaView from '@/pantallas/publicas/RegistroAsambleaView.vue'
import ReciboConvocatoriaView from '@/pantallas/publicas/ReciboConvocatoriaView.vue'
import VerificarView from '@/pantallas/publicas/VerificarView.vue'
import { useEntidad } from '@/stores/entidad'
import { useSesion } from '@/stores/sesion'
import { prepararConDemo } from './ayudantes'

const PH = '01930000-0000-7000-8000-000000000001'
const vid = (n: number) => `01930000-0000-7000-8000-${String(n).padStart(12, '0')}`

async function montar(componente: typeof PapeletaView | typeof VerificarView | typeof ReciboConvocatoriaView, ruta: string, hash = '') {
  window.history.replaceState(null, '', `${ruta}${hash}`)
  const vacia = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/papeleta/:copropiedadId', component: vacia },
      { path: '/verificar/:copropiedadId', component: vacia },
      { path: '/recibido/:copropiedadId', component: vacia },
    ],
  })
  await router.push(ruta)
  const w = mount(componente, { global: { plugins: [router] }, attachTo: document.body })
  await vi.waitFor(async () => {
    await flushPromises()
    expect(w.text()).not.toContain('Cargando')
  })
  return w
}

describe('marco y aviso de las páginas públicas', () => {
  it('el marco muestra la marca, el título y el contenido', () => {
    const w = mount(MarcoPublico, { props: { titulo: 'Papeleta', subtitulo: 'De Ana' }, slots: { default: '<p>hola</p>' } })
    expect(w.get('h1').text()).toBe('Papeleta')
    expect(w.text()).toContain('De Ana')
    expect(w.find('main').text()).toContain('hola')
  })

  it('el enlace no válido dice a quién pedir otro', () => {
    const w = mount(EnlaceNoValido, { props: { quien: 'a la administración' } })
    expect(w.get('[role="alert"]').text()).toBe('Este enlace ya no es válido.')
    expect(w.text()).toContain('Pida uno nuevo a la administración.')
  })
})

describe('PapeletaView', () => {
  beforeEach(() => {
    limpiar(false)
    prepararConDemo()
    olvidarCredencial('papeleta')
  })

  it('sin token avisa que el enlace no es válido', async () => {
    const w = await montar(PapeletaView, `/papeleta/${PH}`)
    expect(w.text()).toContain('Este enlace ya no es válido.')
    w.unmount()
  })

  it('vota una pregunta y confirma por qué bienes; el token sale de la barra', async () => {
    const w = await montar(PapeletaView, `/papeleta/${PH}`, `#t=demo-papeleta-${vid(4409)}`)
    expect(window.location.hash).toBe('')
    expect(w.text()).toContain('¿Aprueba los estados financieros de 2026?')
    const votar = () => w.findAll('button').find((b) => b.text() === 'Votar')!
    expect(votar().attributes('disabled')).toBeDefined()
    await w.findAll('input[type="radio"]')[0]!.setValue(true)
    await w.get('form').trigger('submit')
    await vi.waitFor(async () => {
      await flushPromises()
      expect(w.text()).toContain('Su voto quedó registrado por')
    })
    w.unmount()
  })

  it('el ausente de una asamblea mixta registra su ingreso', async () => {
    const w = await montar(PapeletaView, `/papeleta/${PH}`, `#t=demo-papeleta-${vid(4303)}`)
    expect(w.text()).toContain('Entrar a la videollamada')
    await w.findAll('button').find((b) => b.text() === 'Registrar mi ingreso')!.trigger('click')
    await vi.waitFor(async () => {
      await flushPromises()
      expect(w.text()).toContain('Salir de la asamblea')
    })
    w.unmount()
  })
})

describe('ReciboConvocatoriaView', () => {
  beforeEach(() => {
    limpiar(false)
    prepararConDemo()
    olvidarCredencial('recibo')
  })

  it('sin token avisa que el enlace no es válido', async () => {
    const w = await montar(ReciboConvocatoriaView, `/recibido/${PH}`)
    expect(w.text()).toContain('Este enlace ya no es válido.')
    w.unmount()
  })

  it('abrir el enlace solo muestra la convocatoria; el botón confirma y deja la fecha', async () => {
    const w = await montar(ReciboConvocatoriaView, `/recibido/${PH}`, `#t=demo-recibo-${vid(4002)}`)
    expect(window.location.hash).toBe('')
    expect(w.text()).toContain('Asamblea extraordinaria: fachada')
    expect(w.text()).not.toContain('Quedó registrado')
    await w.findAll('button').find((b) => b.text() === 'Confirmo que recibí la convocatoria')!.trigger('click')
    await vi.waitFor(async () => {
      await flushPromises()
      expect(w.text()).toContain('Quedó registrado que recibió la convocatoria')
    })
    expect(w.findAll('button')).toHaveLength(0)
    w.unmount()
  })

  it('un token que no existe también es un enlace no válido', async () => {
    const w = await montar(ReciboConvocatoriaView, `/recibido/${PH}`, '#t=demo-recibo-inventado')
    expect(w.text()).toContain('Este enlace ya no es válido.')
    w.unmount()
  })
})

describe('VerificarView', () => {
  beforeEach(() => {
    limpiar(false)
    prepararConDemo()
  })

  it('dice si el código corresponde a un certificado', async () => {
    const w = await montar(VerificarView, `/verificar/${PH}`)
    await w.get('input').setValue('PYS-7Q4K-2M9D')
    await w.get('form').trigger('submit')
    await vi.waitFor(async () => {
      await flushPromises()
      expect(w.text()).toContain('Paz y salvo válido')
    })
    await w.get('input').setValue('NADA')
    await w.get('form').trigger('submit')
    await vi.waitFor(async () => {
      await flushPromises()
      expect(w.text()).toContain('no corresponde a ningún certificado')
    })
    w.unmount()
  })
})

describe('RegistroAsambleaView', () => {
  const R = vid(4003)

  beforeEach(() => {
    limpiar(false)
    prepararConDemo()
  })

  async function montarRegistro(reunion = R) {
    const vacia = { template: '<div />' }
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/registro-asamblea/:copropiedadId/:reunionId', name: 'registro-asamblea', component: vacia },
        { path: '/papeleta/:copropiedadId', name: 'papeleta', component: vacia },
      ],
    })
    await router.push(`/registro-asamblea/${PH}/${reunion}`)
    const w = mount(RegistroAsambleaView, { global: { plugins: [router] }, attachTo: document.body })
    await vi.waitFor(async () => {
      await flushPromises()
      expect(w.text()).not.toContain('Cargando')
    })
    return { w, router }
  }

  const campo = (w: Awaited<ReturnType<typeof montarRegistro>>['w'], etiqueta: string) =>
    w.findAll('label').find((l) => l.text().startsWith(etiqueta))!.element.parentElement!.querySelector('input,textarea') as HTMLInputElement

  async function llenar(w: Awaited<ReturnType<typeof montarRegistro>>['w'], valores: Record<string, string>) {
    for (const [etiqueta, v] of Object.entries(valores)) {
      const el = campo(w, etiqueta)
      el.value = v
      el.dispatchEvent(new Event('input'))
    }
  }

  it('una asamblea presencial también recibe el registro adelantado y avisa que la mesa lo aprueba en persona', async () => {
    const { w } = await montarRegistro(vid(4002))
    expect(w.text()).not.toContain('no recibe registros por esta página')
    expect(w.text()).toContain('Esta asamblea es presencial')
    expect(w.text()).toContain('Solo cuenta para el quórum cuando la mesa aprueba su ingreso')
    w.unmount()
  })

  it('una reunión que no existe no tiene página de registro', async () => {
    const { w } = await montarRegistro(vid(9999))
    expect(w.text()).toContain('no recibe registros por esta página')
    w.unmount()
  })

  it('valida lo que falta antes de enviar y dice que quedará pendiente de la mesa', async () => {
    const { w } = await montarRegistro()
    expect(w.text()).toContain('Asamblea ordinaria 2026')
    await w.get('form').trigger('submit')
    await flushPromises()
    expect(w.text()).toContain('Escriba el código de su inmueble')
    expect(w.text()).toContain('El código tiene de 4 a 6 dígitos.')
    expect(w.text()).toContain('Escriba su nombre completo.')
    expect(w.text()).toContain('Escriba su celular o su correo.')
    w.unmount()
  })

  it('con el código correcto el registro queda pendiente y un código malo no revela cuál falló', async () => {
    const { bienesDemo } = await import('@/mocks/unidades')
    const { codigoDemo } = await import('@/mocks/asambleas')
    const { w } = await montarRegistro()
    const datos = { 'Su nombre completo': 'Ana Pérez', 'Su documento de identidad': '12345678', 'Celular (WhatsApp)': '3001234567' }
    await llenar(w, { 'Código del inmueble': bienesDemo()[31]!.codigo, 'Código de registro': '0000', ...datos })
    await w.get('form').trigger('submit')
    await vi.waitFor(async () => {
      await flushPromises()
      expect(w.get('[role="alert"]').text()).toContain('El inmueble o el código de registro no son válidos.')
    })
    await llenar(w, { 'Código de registro': codigoDemo(31) })
    await w.get('form').trigger('submit')
    await vi.waitFor(async () => {
      await flushPromises()
      expect(w.text()).toContain('Queda pendiente de la validación de la mesa.')
    })
    w.unmount()
  })

  it('aprobado por la mesa, la consulta ofrece abrir la papeleta', async () => {
    const { bienesDemo } = await import('@/mocks/unidades')
    const { codigoDemo } = await import('@/mocks/asambleas')
    const a = await import('@/modulos/asambleas/api')
    await useSesion().iniciar('uno', 'x')
    await useEntidad().entrar(PH)
    const pendiente = (await a.listarAutorregistros(PH, R)).find((f) => f.documento_coincide)!
    await a.aprobarAutorregistro(PH, R, pendiente.id, null)
    limpiar(false)
    prepararConDemo()
    const { w, router } = await montarRegistro()
    const bien = bienesDemo().findIndex((b) => b.codigo === pendiente.codigo_bien)
    await llenar(w, { 'Código del inmueble': pendiente.codigo_bien, 'Código de registro': codigoDemo(bien) })
    await w.findAll('button').find((b) => b.text().startsWith('Ya me registré'))!.trigger('click')
    await vi.waitFor(async () => {
      await flushPromises()
      expect(w.text()).toContain('La mesa aprobó su registro.')
    })
    await w.findAll('button').find((b) => b.text() === 'Entrar a mi papeleta')!.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('papeleta')
    expect(router.currentRoute.value.hash).toMatch(/^#t=demo-papeleta-/)
    w.unmount()
  })
})
