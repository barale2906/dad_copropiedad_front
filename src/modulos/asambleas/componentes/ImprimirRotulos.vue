<script setup lang="ts">
/**
 * Rótulos Code 128 para quienes votan en papel, solo con números (se leen con pistola o se digitan en
 * la mesa; sin prefijo es más rápido). Cada número se imprime tantas veces como
 * preguntas se voten (un ejemplar por pregunta; se sugiere según las preguntas de la reunión),
 * todos en una misma línea si caben: se pregunta cuántos por línea y el ancho de las barras se
 * ajusta solo. Se puede imprimir desde que se prepara la asamblea: no exige que el registro esté
 * abierto.
 */
import { computed, ref, watch } from 'vue'
import { useAccion } from '@/composables/useAccion'
import HudBoton from '@/hud/componentes/HudBoton.vue'
import HudCampo from '@/hud/componentes/HudCampo.vue'
import HudDialogo from '@/hud/componentes/HudDialogo.vue'
import { imprimirRotulos, preguntas } from '../api'
import { copiasSugeridas, MAX_ROTULOS_POR_FILA, problemaRotulos } from '../reglas'

const props = defineProps<{ entidadId: string; reunionId: string }>()
const abierto = defineModel<boolean>('abierto', { required: true })

const desde = ref('1')
const cantidad = ref('50')
const copias = ref('1')
const porFila = ref('1')
/** Mientras no lo toque, «por línea» sigue a los ejemplares: una línea por número. */
let porFilaTocado = false
const preguntasTotal = ref<number | null>(null)
const aviso = ref<string | null>(null)

const paquete = computed(() => ({
  desde: Number(desde.value),
  cantidad: Number(cantidad.value),
  copias: Number(copias.value),
  porFila: Number(porFila.value),
}))
/** Cómo se ve el primer rótulo: el backend rellena con ceros hasta 4 dígitos como mínimo. */
const ejemplo = computed(() => String(Number.isInteger(paquete.value.desde) && paquete.value.desde >= 0 ? paquete.value.desde : 1).padStart(4, '0'))
const total = computed(() => (Number.isFinite(paquete.value.cantidad * paquete.value.copias) ? paquete.value.cantidad * paquete.value.copias : 0))
const descarga = useAccion(() => imprimirRotulos(props.entidadId, paquete.value))

watch(copias, (c) => {
  if (!porFilaTocado) porFila.value = String(Math.min(Math.max(Number(c) || 1, 1), MAX_ROTULOS_POR_FILA))
})

// Al abrir se sugiere un ejemplar por pregunta de la reunión.
watch(abierto, async (v) => {
  if (!v) return
  aviso.value = null
  porFilaTocado = false
  descarga.reiniciar()
  try {
    preguntasTotal.value = (await preguntas(props.entidadId, props.reunionId)).length
    copias.value = String(copiasSugeridas(preguntasTotal.value))
  } catch {
    preguntasTotal.value = null
  }
})

async function imprimir() {
  aviso.value = problemaRotulos(paquete.value)
  if (aviso.value) return
  if ((await descarga.ejecutar()).ok) abierto.value = false
}
</script>

<template>
  <HudDialogo
    v-model:abierto="abierto"
    titulo="Imprimir rótulos"
  >
    <form
      id="formulario-rotulos"
      class="campos"
      novalidate
      @submit.prevent="imprimir"
    >
      <p class="texto-2">
        PDF con rótulos Code 128 para recortar y entregar a quienes votan en papel. Cada persona recibe la tira con todos los
        ejemplares de su número: uno para entregar en cada pregunta. Llevan solo números (por ejemplo {{ ejemplo }}) para leerlos con
        la pistola o digitarlos más rápido.
      </p>
      <div class="filtros">
        <HudCampo
          v-model="desde"
          etiqueta="Desde el número"
          modo-entrada="numeric"
        />
        <HudCampo
          v-model="cantidad"
          etiqueta="Cuántos números"
          modo-entrada="numeric"
        />
        <HudCampo
          v-model="copias"
          etiqueta="Ejemplares de cada número"
          modo-entrada="numeric"
          :ayuda="preguntasTotal === null ? undefined : `La asamblea tiene ${preguntasTotal} pregunta(s): un ejemplar por pregunta.`"
        />
      </div>
      <HudCampo
        v-model="porFila"
        etiqueta="Cuántos por línea"
        modo-entrada="numeric"
        :ayuda="`Cada número empieza en una línea nueva. Hasta ${MAX_ROTULOS_POR_FILA}: más por línea, barras más finas.`"
        @update:model-value="porFilaTocado = true"
      />
      <p class="texto-2">
        Se imprimirán {{ total }} rótulos en total.
      </p>
      <p
        v-if="aviso || descarga.error.value"
        class="error"
        role="alert"
      >
        {{ aviso ?? descarga.error.value }}
      </p>
    </form>
    <template #acciones>
      <HudBoton
        variante="fantasma"
        @click="abierto = false"
      >
        Cancelar
      </HudBoton>
      <HudBoton
        tipo="submit"
        form="formulario-rotulos"
        :cargando="descarga.cargando.value"
      >
        Descargar PDF
      </HudBoton>
    </template>
  </HudDialogo>
</template>

<style scoped src="../vistas/asambleas.css"></style>
