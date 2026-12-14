import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { error } from '@/mocks/http'
import SelectorEntidadView from '@/pantallas/SelectorEntidadView.vue'
import ConfigurarPlataforma from '@/pantallas/componentes/ConfigurarPlataforma.vue'
import { useCuenta } from '@/stores/cuenta'
import { useSesion } from '@/stores/sesion'
import { conRespuesta, prepararConDemo } from './ayudantes'

const push = vi.fn()
vi.mock('vue-router', async (original) => ({
  ...(await original<typeof import('vue-router')>()),
  useRouter: () => ({ push, replace: vi.fn() }),
}))

const global = { stubs: { RouterLink: RouterLinkStub } }

async function entrarComo(usuario: string) {
  await useSesion().iniciar(usuario, 'demo')
  await useCuenta().asegurar()
}

async function enviar(w: ReturnType<typeof mount>) {
  await w.get('form').trigger('submit')
  await flushPromises()
}

describe('primer arranque de la plataforma', () => {
  beforeEach(() => {
    push.mockClear()
    prepararConDemo()
  })

  it('el selector la ofrece al superusuario sin plataforma, y no a una cuenta sin roles', async () => {
    await entrarComo('fundador')
    const con = mount(SelectorEntidadView, { global })
    await flushPromises()
    expect(con.get('h1').text()).toBe('Configure la plataforma')
    expect(con.get('.nombre-usuario').text()).toContain('Andrés Administrador')

    prepararConDemo()
    await entrarComo('nuevo')
    const sin = mount(SelectorEntidadView, { global })
    await flushPromises()
    expect(sin.get('h1').text()).toBe('Su cuenta aún no tiene roles')
    expect(sin.findComponent(ConfigurarPlataforma).exists()).toBe(false)
  })

  it('no la ofrece si la entidad de la plataforma ya existe', async () => {
    await entrarComo('plataforma')
    const w = mount(SelectorEntidadView, { global })
    await flushPromises()
    expect(w.get('h1').text()).toBe('¿Dónde va a trabajar hoy?')
    expect(w.text()).not.toContain('Configure la plataforma')
  })

  it('no exige segundo factor: eso lo decide el backend', async () => {
    await entrarComo('fundador')
    const cuenta = useCuenta()
    cuenta.perfil = { ...cuenta.perfil!, segundo_factor_activo: false }
    expect(mount(ConfigurarPlataforma, { global }).find('form').exists()).toBe(true)
  })

  it('si el backend lo exige, lleva a activarlo', async () => {
    await entrarComo('fundador')
    conRespuesta('POST', /^\/plataforma\/entidades$/, () => error(403, 'segundo_factor_requerido', 'Exige segundo factor.'))
    const w = mount(ConfigurarPlataforma, { global })
    await w.get('input').setValue('GISLA S.A.S.')
    await enviar(w)
    expect(push).toHaveBeenCalledWith({ name: 'cuenta', hash: '#segundo-factor' })
  })

  it('valida, crea la empresa, la designa y entra a ella', async () => {
    await entrarComo('fundador')
    const w = mount(ConfigurarPlataforma, { global })
    await enviar(w)
    expect(w.text()).toContain('Escriba el nombre')
    expect(push).not.toHaveBeenCalled()

    const [nombre, nit] = w.findAll('input')
    await nombre!.setValue('GISLA S.A.S.')
    await nit!.setValue('901.713.998-3')
    await enviar(w)

    const [entidad] = useSesion().entidades
    expect(entidad).toMatchObject({ nombre: 'GISLA S.A.S.', nit: '901713998-3', tipo: 'plataforma' })
    expect(push).toHaveBeenCalledWith({ name: 'maqueta', params: { entidadId: entidad!.entidad_id } })
  })

  it('si falla la designación, el reintento no crea otra empresa', async () => {
    await entrarComo('fundador')
    conRespuesta('PUT', /entidad-plataforma$/, () => new Response(null, { status: 500 }))
    const w = mount(ConfigurarPlataforma, { global })
    await w.get('input').setValue('GISLA S.A.S.')
    await enviar(w)
    expect(w.find('[role="alert"]').exists()).toBe(true)
    await enviar(w)
    expect(useSesion().entidades).toHaveLength(1)
    expect(push).not.toHaveBeenCalled()
  })
})
