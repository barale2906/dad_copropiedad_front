/**
 * Navegación con teclado en una lista de filas con acciones (los resultados de la mesa de registro):
 * desde el campo de búsqueda, Flecha abajo o Intro pasan a la primera fila; dentro de la lista,
 * Arriba/Abajo cambian de fila, Izquierda/Derecha de acción dentro de la fila y Escape regresa al
 * campo. Tab sigue funcionando en el orden natural. Son funciones puras sobre el DOM para
 * poder probarlas sin montar componentes.
 */

const ACCIONES = 'button:not(:disabled), a[href]'

/** Las acciones (botones y enlaces activos) de una fila, en el orden de la pantalla. */
export function accionesDeFila(fila: Element): HTMLElement[] {
  return Array.from(fila.querySelectorAll<HTMLElement>(ACCIONES))
}

function filas(lista: HTMLElement): HTMLElement[] {
  return Array.from(lista.children).filter((f): f is HTMLElement => f instanceof HTMLElement && accionesDeFila(f).length > 0)
}

/** Pasa el foco a la primera acción de la primera fila; `false` si no hay nada a donde ir. */
export function entrarALista(lista: HTMLElement | null): boolean {
  const primera = lista ? filas(lista)[0] : undefined
  const accion = primera ? accionesDeFila(primera)[0] : undefined
  accion?.focus()
  return !!accion
}

/** Teclas del campo de búsqueda: Flecha abajo o Intro llevan a los resultados. */
export function teclaEnCampo(e: KeyboardEvent, lista: HTMLElement | null): void {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
  if ((e.key === 'ArrowDown' || e.key === 'Enter') && entrarALista(lista)) e.preventDefault()
}

/**
 * Teclas dentro de la lista. `campo` es el campo de búsqueda al que se regresa con Flecha arriba
 * desde la primera fila o con Escape.
 */
export function teclaEnLista(e: KeyboardEvent, lista: HTMLElement, campo: HTMLInputElement | null): void {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
  const actual = e.target instanceof HTMLElement ? e.target.closest<HTMLElement>(ACCIONES) : null
  if (!actual) return
  const todas = filas(lista)
  const fila = todas.find((f) => f.contains(actual))
  if (!fila) return
  const i = todas.indexOf(fila)
  const acciones = accionesDeFila(fila)
  const j = acciones.indexOf(actual)

  let destino: HTMLElement | null | undefined
  switch (e.key) {
    case 'ArrowDown':
      destino = todas[i + 1] ? accionesDeFila(todas[i + 1]!)[0] : actual
      break
    case 'ArrowUp':
      destino = i > 0 ? accionesDeFila(todas[i - 1]!)[0] : campo
      break
    case 'ArrowRight':
      destino = acciones[Math.min(j + 1, acciones.length - 1)]
      break
    case 'ArrowLeft':
      destino = acciones[Math.max(j - 1, 0)]
      break
    case 'Escape':
      destino = campo
      break
    default:
      return
  }
  if (!destino) return
  e.preventDefault()
  destino.focus()
  if (destino === campo) campo?.select()
}
