import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { aplicarOrden, moverId, useReordenar } from '@/composables/useReordenar'

interface Fila {
  id: string
  fijo?: boolean
}
const fila = (id: string, fijo = false): Fila => ({ id, fijo })

describe('moverId', () => {
  it('lleva el elemento al lugar del destino, en ambos sentidos', () => {
    expect(moverId(['a', 'b', 'c', 'd'], 'a', 'c')).toEqual(['b', 'c', 'a', 'd'])
    expect(moverId(['a', 'b', 'c', 'd'], 'd', 'b')).toEqual(['a', 'd', 'b', 'c'])
  })

  it('no cambia nada si el origen es el destino o alguno no está', () => {
    expect(moverId(['a', 'b'], 'a', 'a')).toEqual(['a', 'b'])
    expect(moverId(['a', 'b'], 'x', 'b')).toEqual(['a', 'b'])
  })
})

describe('aplicarOrden', () => {
  it('reparte los movibles en los lugares que ocupan y deja los fijos donde están', () => {
    const items = [fila('a'), fila('t', true), fila('b'), fila('c')]
    const r = aplicarOrden(items, ['c', 'a', 'b'], (x) => !x.fijo)
    expect(r.map((x) => x.id)).toEqual(['c', 't', 'a', 'b'])
  })
})

describe('useReordenar', () => {
  function preparar(guardar: (ids: string[]) => Promise<boolean>) {
    const items = ref([fila('a'), fila('t', true), fila('b'), fila('c')])
    const o = useReordenar(() => items.value, { puedeMover: (x) => !x.fijo, guardar })
    return { items, o }
  }

  it('«Bajar» cambia la lista al instante y guarda solo los movibles', async () => {
    const guardar = vi.fn().mockResolvedValue(true)
    const { o } = preparar(guardar)
    await o.bajar(o.visibles.value[0]!)
    expect(guardar).toHaveBeenCalledWith(['b', 'a', 'c'])
    expect(o.visibles.value.map((x) => x.id)).toEqual(['b', 't', 'a', 'c'])
  })

  it('si el guardado falla, la lista vuelve a como estaba', async () => {
    const { o } = preparar(vi.fn().mockResolvedValue(false))
    await o.subir(o.visibles.value[3]!)
    expect(o.visibles.value.map((x) => x.id)).toEqual(['a', 't', 'b', 'c'])
  })

  it('no sube el primero ni baja el último, y lo fijo no se mueve', () => {
    const { o } = preparar(vi.fn().mockResolvedValue(true))
    const [a, t, , c] = o.visibles.value
    expect(o.puedeSubir(a!)).toBe(false)
    expect(o.puedeBajar(c!)).toBe(false)
    expect(o.puedeSubir(t!)).toBe(false)
    expect(o.puedeArrastrar(t!)).toBe(false)
    expect(o.puedeArrastrar(a!)).toBe(true)
  })

  it('arrastrar y soltar sobre otra fila mueve el elemento', async () => {
    const guardar = vi.fn().mockResolvedValue(true)
    const { o } = preparar(guardar)
    const [a, , , c] = o.visibles.value
    const evento = () => ({ preventDefault: vi.fn(), dataTransfer: { setData: vi.fn(), effectAllowed: '', dropEffect: '' } }) as unknown as DragEvent
    o.alArrastrar(evento(), c!)
    expect(o.arrastrando.value).toBe('c')
    o.alPasar(evento(), a!)
    expect(o.sobre.value).toBe('a')
    await o.alSoltar(evento(), a!)
    expect(guardar).toHaveBeenCalledWith(['c', 'a', 'b'])
    expect(o.arrastrando.value).toBeNull()
  })

  it('soltar sobre una fila que no se mueve no hace nada', async () => {
    const guardar = vi.fn().mockResolvedValue(true)
    const { o } = preparar(guardar)
    const [a, t] = o.visibles.value
    const evento = () => ({ preventDefault: vi.fn(), dataTransfer: { setData: vi.fn() } }) as unknown as DragEvent
    o.alArrastrar(evento(), a!)
    await o.alSoltar(evento(), t!)
    expect(guardar).not.toHaveBeenCalled()
  })
})
