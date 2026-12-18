import { describe, expect, it } from 'vitest'
import { compararCodigos } from '@/formato/codigos'

const ordenar = (codigos: string[]) => [...codigos].sort(compararCodigos)

describe('orden natural de códigos', () => {
  it('los pisos siguen el orden numérico: T1-1101 … T1-1908 antes de T1-11001', () => {
    expect(ordenar(['T1-11001', 'T1-1201', 'T1-1101', 'T1-1908', 'T1-11708', 'T1-1102'])).toEqual([
      'T1-1101',
      'T1-1102',
      'T1-1201',
      'T1-1908',
      'T1-11001',
      'T1-11708',
    ])
  })

  it('las letras van antes que los números', () => {
    expect(ordenar(['T1-2', 'T1-B', 'T1-10', 'T1-A', 'T1-1'])).toEqual(['T1-A', 'T1-B', 'T1-1', 'T1-2', 'T1-10'])
    expect(ordenar(['T1-1', 'T1-A1'])).toEqual(['T1-A1', 'T1-1'])
  })

  it('la torre se ordena como número antes que el apartamento', () => {
    expect(ordenar(['T10-101', 'T2-101', 'T1-999', 'T2-99'])).toEqual(['T1-999', 'T2-99', 'T2-101', 'T10-101'])
  })

  it('ignora mayúsculas y los ceros a la izquierda', () => {
    expect(compararCodigos('t1-a', 'T1-A')).toBe(0)
    expect(compararCodigos('T1-007', 'T1-7')).toBe(0)
    expect(compararCodigos('T1-007', 'T1-8')).toBe(-1)
  })
})
