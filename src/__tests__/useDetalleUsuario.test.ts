import { beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import { limpiar } from '@/api/tokens'
import { listarRoles, listarUsuarios } from '@/api/usuarios'
import { useDetalleUsuario } from '@/composables/useDetalleUsuario'
import { useSesion } from '@/stores/sesion'
import { conRespuesta, prepararConDemo } from './ayudantes'

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))

const PH = '01930000-0000-7000-8000-000000000001'

beforeEach(async () => {
  limpiar(false)
  prepararConDemo()
  await useSesion().iniciar('admin', 'x')
})

describe('useDetalleUsuario', () => {
  it('carga los roles vigentes, quita uno y avisa el cambio', async () => {
    const roles = await listarRoles(PH)
    const laura = (await listarUsuarios(PH, undefined, 'laura')).datos[0]!
    const alCambio = vi.fn()
    const d = effectScope().run(() => useDetalleUsuario(() => PH, () => roles, alCambio))!
    d.abrir(laura)
    await vi.waitFor(() => expect(d.estado).toBe('listo'))
    expect(d.asignaciones.map((a) => a.rol)).toEqual(['Contador'])
    expect(await d.quitar(d.asignaciones[0]!.id)).toBe(true)
    expect(alCambio).toHaveBeenCalled()
    expect(d.asignaciones).toEqual([])
  })

  it('el código se reenvía solo si la contraseña está pendiente; los errores quedan visibles', async () => {
    const roles = await listarRoles(PH)
    const { datos } = await listarUsuarios(PH)
    const pedro = datos.find((u) => u.contrasena_pendiente)!
    const laura = datos.find((u) => !u.contrasena_pendiente && u.nombre.startsWith('Laura'))!
    const d = effectScope().run(() => useDetalleUsuario(() => PH, () => roles, () => undefined))!
    d.abrir(pedro)
    await d.reenviar()
    expect(d.codigoEnviado).toBe(true)
    d.abrir(laura)
    expect(d.codigoEnviado).toBe(false)
    await d.reenviar()
    expect(d.errorReenviar).toBeTruthy()
    expect(await d.quitar('no-existe')).toBe(false)
    expect(d.errorQuitar).toBeTruthy()
  })

  it('edita los datos: abre el formulario, guarda y avisa el cambio', async () => {
    const pedro = (await listarUsuarios(PH, undefined, 'pedro')).datos[0]!
    const alCambio = vi.fn()
    const d = effectScope().run(() => useDetalleUsuario(() => PH, () => [], alCambio))!
    d.abrir(pedro)
    await d.editar()
    expect(d.edicion).toMatchObject({ paso: 'formulario', datos: { puede_cambiar_correo: true } })

    await d.guardar({ correo: 'laura@demo.dad' })
    expect(d.errorEdicion).toContain('otra cuenta')
    expect(d.edicion.paso).toBe('formulario')

    await d.guardar({ nombre: 'Pedro Pérez', telefono: '573001234567' })
    expect(d.errorEdicion).toBeNull()
    expect(d.edicion.paso).toBe('cerrada')
    expect(d.guardado).toMatchObject({ nombre: 'Pedro Pérez', telefono: '573001234567' })
    expect(alCambio).toHaveBeenCalled()

    // Al abrir otro usuario no queda nada del anterior.
    d.abrir(pedro)
    expect(d.guardado).toBeNull()
  })

  it('el correo de una cuenta activa solo se cambia por la ruta de la plataforma', async () => {
    const laura = (await listarUsuarios(PH, undefined, 'laura')).datos[0]!
    const crear = (destinoEdicion?: () => { plataforma: string }) =>
      effectScope().run(() => useDetalleUsuario(() => PH, () => [], () => undefined, destinoEdicion))!

    const entidad = crear()
    entidad.abrir(laura)
    await entidad.editar()
    expect(entidad.edicion).toMatchObject({ datos: { puede_cambiar_correo: false } })
    await entidad.guardar({ correo: 'laura.nueva@demo.dad' })
    expect(entidad.errorEdicion).toContain('plataforma')

    const plataforma = crear(() => ({ plataforma: PH }))
    plataforma.abrir(laura)
    await plataforma.editar()
    expect(plataforma.edicion).toMatchObject({ datos: { puede_cambiar_correo: true } })
    await plataforma.guardar({ correo: 'laura.nueva@demo.dad' })
    expect(plataforma.guardado).toMatchObject({ correo: 'laura.nueva@demo.dad' })
  })

  it('si los datos no cargan, no abre el formulario y dice por qué', async () => {
    const pedro = (await listarUsuarios(PH, undefined, 'pedro')).datos[0]!
    conRespuesta('GET', /\/usuarios\/[^/]+$/, () => new Response(null, { status: 500 }))
    const d = effectScope().run(() => useDetalleUsuario(() => PH, () => [], () => undefined))!
    d.abrir(pedro)
    await d.editar()
    expect(d.edicion.paso).toBe('cerrada')
    expect(d.errorEdicion).toBeTruthy()
  })

  it('si las asignaciones no cargan, queda en error', async () => {
    conRespuesta('GET', /\/asignaciones$/, () => new Response(null, { status: 500 }))
    const d = effectScope().run(() => useDetalleUsuario(() => PH, () => [], () => undefined))!
    d.abrir({ cuenta_id: 'c', nombre: 'X', estado: 'activa', contrasena_pendiente: false, roles: [] })
    await vi.waitFor(() => expect(d.estado).toBe('error'))
    expect(d.error).toBeTruthy()
  })
})
