import { describe, expect, it } from 'vitest'
import { mismoCelular } from '@/formato/celular'

describe('mismoCelular', () => {
  it('compara sin indicativo, espacios ni guiones', () => {
    expect(mismoCelular('573001112233', '300 111-2233')).toBe(true)
    expect(mismoCelular('+57 300 111 2233', '3001112233')).toBe(true)
  })

  it('distingue números diferentes y nunca iguala dos vacíos', () => {
    expect(mismoCelular('3001112233', '3001112234')).toBe(false)
    expect(mismoCelular(null, undefined)).toBe(false)
    expect(mismoCelular('', '')).toBe(false)
  })
})
