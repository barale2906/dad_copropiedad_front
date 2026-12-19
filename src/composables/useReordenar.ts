import { computed, ref, watch } from 'vue'

/**
 * Mueve `origen` a la posición que hoy ocupa `destino` dentro de `ids` (arrastrar y soltar).
 * Si alguno no está en la lista, la devuelve igual.
 */
export function moverId(ids: string[], origen: string, destino: string): string[] {
  const de = ids.indexOf(origen)
  const a = ids.indexOf(destino)
  if (de < 0 || a < 0 || de === a) return ids
  const nuevo = [...ids]
  nuevo.splice(de, 1)
  nuevo.splice(a, 0, origen)
  return nuevo
}

/**
 * Reparte los elementos movibles en los lugares que ya ocupan entre sí: lo que no se mueve (un punto
 * ya tratado, una pregunta ya abierta) conserva su posición. `movibles` trae los ids en el orden nuevo.
 */
export function aplicarOrden<T extends { id: string }>(items: T[], movibles: string[], puedeMover: (x: T) => boolean): T[] {
  const porId = new Map(items.map((x) => [x.id, x]))
  const cola = movibles.map((id) => porId.get(id)).filter((x): x is T => !!x)
  let siguiente = 0
  return items.map((x) => (puedeMover(x) ? (cola[siguiente++] ?? x) : x))
}

export interface OpcionesReordenar<T extends { id: string }> {
  /** Qué elementos se pueden mover (los demás no se arrastran ni se cruzan). */
  puedeMover: (x: T) => boolean
  /**
   * Guarda el orden nuevo (`ids` de los movibles, en su secuencia). Devuelve `false` si falló: la
   * lista vuelve a como estaba.
   */
  guardar: (ids: string[]) => Promise<boolean>
}

/**
 * Reordenar una lista con arrastrar y soltar (HTML5) y con botones «Subir» y «Bajar», que son la
 * alternativa del teclado y de las pantallas táctiles (donde arrastrar no funciona). La lista que
 * se muestra (`visibles`) cambia al instante y vuelve a la de `items` si el guardado falla o si
 * `items` se recarga.
 *
 * ```vue
 * <li v-for="x in visibles" draggable="true" @dragstart="alArrastrar($event, x)" @dragover="alPasar($event, x)"
 *     @drop="alSoltar($event, x)" @dragend="alTerminar">
 * ```
 */
export function useReordenar<T extends { id: string }>(items: () => T[], opciones: OpcionesReordenar<T>) {
  /** El orden local mientras se guarda; `null` = el de `items`. */
  const local = ref<string[] | null>(null)
  const arrastrando = ref<string | null>(null)
  const sobre = ref<string | null>(null)
  const guardando = ref(false)

  const movibles = computed(() => items().filter(opciones.puedeMover).map((x) => x.id))
  const visibles = computed<T[]>(() => (local.value ? aplicarOrden(items(), local.value, opciones.puedeMover) : items()))
  const idsMovibles = computed(() => visibles.value.filter(opciones.puedeMover).map((x) => x.id))

  // Una recarga trae el orden del servidor: el local ya no hace falta.
  watch(items, () => (local.value = null))

  const puedeArrastrar = (x: T) => opciones.puedeMover(x) && !guardando.value

  async function aplicar(nuevo: string[]) {
    if (guardando.value || nuevo.join() === idsMovibles.value.join()) return
    local.value = nuevo
    guardando.value = true
    try {
      if (!(await opciones.guardar(nuevo))) local.value = null
    } finally {
      guardando.value = false
    }
  }

  function alArrastrar(e: DragEvent, x: T) {
    if (!puedeArrastrar(x)) {
      e.preventDefault()
      return
    }
    arrastrando.value = x.id
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', x.id)
    }
  }

  function alPasar(e: DragEvent, x: T) {
    if (!arrastrando.value || !opciones.puedeMover(x)) return
    e.preventDefault()
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
    sobre.value = x.id
  }

  async function alSoltar(e: DragEvent, x: T) {
    e.preventDefault()
    const origen = arrastrando.value
    alTerminar()
    if (!origen || !opciones.puedeMover(x)) return
    await aplicar(moverId(idsMovibles.value, origen, x.id))
  }

  function alTerminar() {
    arrastrando.value = null
    sobre.value = null
  }

  /** Posición de `x` entre los movibles, o -1 si no se mueve. */
  const posicion = (x: T) => idsMovibles.value.indexOf(x.id)
  const puedeSubir = (x: T) => !guardando.value && posicion(x) > 0
  const puedeBajar = (x: T) => !guardando.value && posicion(x) >= 0 && posicion(x) < idsMovibles.value.length - 1

  async function mover(x: T, paso: -1 | 1) {
    const ids = idsMovibles.value
    const de = ids.indexOf(x.id)
    const a = de + paso
    if (de < 0 || a < 0 || a >= ids.length) return
    await aplicar(moverId(ids, x.id, ids[a]!))
  }

  return {
    visibles,
    movibles,
    arrastrando,
    sobre,
    guardando,
    puedeArrastrar,
    puedeSubir,
    puedeBajar,
    subir: (x: T) => mover(x, -1),
    bajar: (x: T) => mover(x, 1),
    alArrastrar,
    alPasar,
    alSoltar,
    alTerminar,
  }
}
