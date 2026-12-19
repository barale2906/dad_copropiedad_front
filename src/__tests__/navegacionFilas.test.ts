import { beforeEach, describe, expect, it } from 'vitest'
import { accionesDeFila, entrarALista, teclaEnCampo, teclaEnLista } from '@/composables/navegacionFilas'

/** Dos filas: la primera con dos acciones; la segunda con una activa y otra deshabilitada. */
function montar() {
  document.body.innerHTML = `
    <input type="search" id="campo">
    <ul id="lista">
      <li id="f1"><span>T1-401</span><button id="a1">Registrar</button><button id="a2">Con poder</button></li>
      <li id="f2"><span>T1-402</span><button id="b1">Registrar</button><button id="b2" disabled>Otra</button></li>
    </ul>`
  const g = (id: string) => document.getElementById(id)!
  return { campo: g('campo') as HTMLInputElement, lista: g('lista'), a1: g('a1'), a2: g('a2'), b1: g('b1'), f1: g('f1') }
}

function tecla(destino: HTMLElement, key: string, init: KeyboardEventInit = {}) {
  const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
  Object.defineProperty(e, 'target', { value: destino })
  return e
}

describe('navegación con teclado en los resultados', () => {
  let d: ReturnType<typeof montar>
  beforeEach(() => {
    d = montar()
  })

  it('las acciones de una fila excluyen las deshabilitadas', () => {
    expect(accionesDeFila(d.f1)).toHaveLength(2)
    expect(accionesDeFila(document.getElementById('f2')!)).toHaveLength(1)
  })

  it('Flecha abajo e Intro en el campo pasan a la primera acción de la primera fila', () => {
    for (const key of ['ArrowDown', 'Enter']) {
      d.campo.focus()
      const e = tecla(d.campo, key)
      teclaEnCampo(e, d.lista)
      expect(document.activeElement).toBe(d.a1)
      expect(e.defaultPrevented).toBe(true)
    }
  })

  it('sin resultados el campo conserva su comportamiento', () => {
    const e = tecla(d.campo, 'ArrowDown')
    teclaEnCampo(e, null)
    expect(e.defaultPrevented).toBe(false)
    expect(entrarALista(null)).toBe(false)
  })

  it('Arriba y Abajo cambian de inmueble; Arriba desde el primero vuelve al campo', () => {
    d.a1.focus()
    teclaEnLista(tecla(d.a1, 'ArrowDown'), d.lista, d.campo)
    expect(document.activeElement).toBe(d.b1)
    teclaEnLista(tecla(d.b1, 'ArrowDown'), d.lista, d.campo)
    expect(document.activeElement).toBe(d.b1)
    teclaEnLista(tecla(d.b1, 'ArrowUp'), d.lista, d.campo)
    expect(document.activeElement).toBe(d.a1)
    teclaEnLista(tecla(d.a1, 'ArrowUp'), d.lista, d.campo)
    expect(document.activeElement).toBe(d.campo)
  })

  it('Izquierda y Derecha cambian de acción dentro de la fila sin salirse de ella', () => {
    d.a1.focus()
    teclaEnLista(tecla(d.a1, 'ArrowRight'), d.lista, d.campo)
    expect(document.activeElement).toBe(d.a2)
    teclaEnLista(tecla(d.a2, 'ArrowRight'), d.lista, d.campo)
    expect(document.activeElement).toBe(d.a2)
    teclaEnLista(tecla(d.a2, 'ArrowLeft'), d.lista, d.campo)
    expect(document.activeElement).toBe(d.a1)
  })

  it('Escape regresa al campo y las combinaciones con modificadores no se tocan', () => {
    d.a2.focus()
    const con = tecla(d.a2, 'ArrowUp', { ctrlKey: true })
    teclaEnLista(con, d.lista, d.campo)
    expect(con.defaultPrevented).toBe(false)
    teclaEnLista(tecla(d.a2, 'Escape'), d.lista, d.campo)
    expect(document.activeElement).toBe(d.campo)
  })
})
