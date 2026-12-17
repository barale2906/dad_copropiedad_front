import { beforeEach, describe, expect, it } from 'vitest'
import { limpiar } from '@/api/tokens'
import { abrirSoporte, listarAsambleas } from '@/modulos/plataforma/api-clientes'
import { useEntidad } from '@/stores/entidad'
import { useSesion } from '@/stores/sesion'
import { prepararConDemo } from '../ayudantes'

const PH = '01930000-0000-7000-8000-000000000001'

describe('asambleas desde el centro de operación (demo)', () => {
  beforeEach(() => {
    limpiar()
    prepararConDemo()
  })

  it('lista las de los clientes por grupo y por nombre', async () => {
    await useSesion().iniciar('plataforma', 'x')

    const todas = (await listarAsambleas(undefined)).datos
    const pasadas = (await listarAsambleas(undefined, { grupo: 'pasadas' })).datos

    expect(todas.length).toBeGreaterThan(pasadas.length)
    expect(pasadas.every((a) => a.estado === 'cerrada' || a.estado === 'cancelada')).toBe(true)
    expect((await listarAsambleas(undefined, { q: 'no existe' })).datos).toEqual([])
  })

  it('para gestionar un cliente necesita permisos en él: sin ellos no entra', async () => {
    await useSesion().iniciar('plataforma', 'x')

    await expect(useEntidad().entrar(PH)).rejects.toThrow('no tiene acceso')

    await abrirSoporte(PH, 'Acompañar la asamblea')
    await useEntidad().entrar(PH)
    expect(useEntidad().modoSoporte).toBe(true)
    expect(useSesion().entidades.map((e) => e.entidad_id)).toContain(PH)
  })
})
