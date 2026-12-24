<script setup lang="ts">
/**
 * Acción de una fila (listas y tablas): icono con su texto debajo, todas del mismo ancho para que
 * queden alineadas entre filas. El icono y el tono salen del catálogo `hud/acciones.ts`.
 */
import { computed, type Component } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { ACCIONES, type NombreAccion, type TonoAccion } from '../acciones'

const props = withDefaults(
  defineProps<{
    /** Verbo del catálogo o, si la acción es propia de una pantalla, su icono. */
    icono: NombreAccion | Component
    /** Con un destino se dibuja como enlace (navegar); sin él, como botón (acción). */
    a?: RouteLocationRaw
    /** La acción esperada de la fila: se resalta. */
    principal?: boolean
    cargando?: boolean
    deshabilitado?: boolean
  }>(),
  { a: undefined },
)

const accion = computed<{ icono: Component; tono?: TonoAccion }>(() => (typeof props.icono === 'string' ? ACCIONES[props.icono as NombreAccion] : { icono: props.icono }))
</script>

<template>
  <RouterLink
    v-if="a"
    :to="a"
    class="hud-accion"
    :class="[accion.tono, { principal }]"
  >
    <component
      :is="accion.icono"
      aria-hidden="true"
    />
    <span><slot /></span>
  </RouterLink>
  <button
    v-else
    type="button"
    class="hud-accion"
    :class="[accion.tono, { principal }]"
    :disabled="deshabilitado || cargando"
    :aria-busy="cargando || undefined"
  >
    <component
      :is="accion.icono"
      aria-hidden="true"
    />
    <span><slot /></span>
  </button>
</template>

<style scoped>
.hud-accion {
  position: relative;
  display: inline-grid;
  flex: none;
  justify-items: center;
  align-content: start;
  gap: 4px;
  width: 84px;
  min-height: 60px;
  padding: 8px 4px;
  border: 1px solid var(--linea);
  background: transparent;
  color: var(--texto-2);
  font-family: var(--fuente);
  font-size: 11px;
  line-height: 1.2;
  text-align: center;
  text-decoration: none;
  white-space: normal;
  vertical-align: middle;
  cursor: pointer;
}

.hud-accion svg {
  font-size: 22px;
  color: var(--cian);
}

.precaucion svg {
  color: var(--ambar);
}

.peligro svg {
  color: var(--magenta);
}

.principal {
  border-color: var(--cian);
  background: var(--cian-tenue);
  color: var(--texto);
}

.hud-accion:hover:not(:disabled) {
  background: var(--superficie-alta);
  color: var(--texto);
}

/* Foco de teclado: el mismo anillo interior de `HudBoton`. */
.hud-accion:focus-visible {
  outline: none;
  background: rgb(56 232 255 / 30%);
  box-shadow:
    inset 0 0 0 2px var(--texto),
    inset 0 0 0 5px var(--fondo);
  color: var(--texto);
}

.hud-accion:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.hud-accion[aria-busy='true'] {
  cursor: progress;
}
</style>
