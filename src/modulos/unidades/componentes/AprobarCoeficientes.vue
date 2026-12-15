<script setup lang="ts">
/**
 * El paso que falta después de importar: aprobar el cuadro de coeficientes que dejó la carga. Sin
 * aprobarlo los bienes quedan sin coeficiente, así que el aviso sigue hasta que se haga, aunque
 * se salga de la pantalla y se vuelva. Si el cuadro no es válido, dice por qué y dónde corregirlo.
 */
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { mensajeDeError } from '@/api/errores'
import type { DetalleCuadro } from '@/api/tipos'
import { useAccion } from '@/composables/useAccion'
import { coeficiente } from '@/formato/decimales'
import HudBoton from '@/hud/componentes/HudBoton.vue'
import HudDialogo from '@/hud/componentes/HudDialogo.vue'
import HudEstado from '@/hud/componentes/HudEstado.vue'
import { useEntidad } from '@/stores/entidad'
import { activarCuadro, cuadros, detalleCuadro, listarImportaciones } from '../api'
import { diferenciaEnPorcentaje } from '../coeficientes'

const route = useRoute()
const entidad = useEntidad()
const idEntidad = computed(() => entidad.activa?.entidad_id ?? '')
const puedeAprobar = computed(() => entidad.tienePermiso('bienes_privados.coeficientes.activar'))

const pendiente = ref<DetalleCuadro | null>(null)
const errorCarga = ref<string | null>(null)
const confirmando = ref(false)
const aprobado = ref(false)

const rutaCoeficientes = computed(() => ({
  name: 'modulo',
  params: { ...route.params, accion: 'coeficientes', id: pendiente.value?.cuadro.id ?? '' },
}))

/** El borrador que dejó la carga aplicada más reciente, si aún no se ha aprobado. */
async function cargar() {
  errorCarga.value = null
  try {
    const [cargas, lista] = await Promise.all([listarImportaciones(idEntidad.value, undefined), cuadros(idEntidad.value)])
    const borradores = new Set(lista.filter((c) => c.estado === 'borrador').map((c) => c.id))
    const cuadroId = cargas.datos
      .filter((c) => c.estado === 'aplicada')
      .map((c) => c.resumen.cuadro_borrador_id)
      .find((c) => c && borradores.has(c))
    pendiente.value = cuadroId ? await detalleCuadro(idEntidad.value, cuadroId) : null
  } catch (e) {
    errorCarga.value = mensajeDeError(e)
  }
}

const aprobar = useAccion(() => activarCuadro(idEntidad.value, pendiente.value?.cuadro.id ?? ''))

function pedirAprobacion() {
  aprobar.reiniciar()
  confirmando.value = true
}

async function confirmar() {
  const r = await aprobar.ejecutar()
  if (!r.ok) return
  confirmando.value = false
  aprobado.value = true
}

onMounted(cargar)
</script>

<template>
  <HudEstado
    v-if="errorCarga"
    estado="error"
    :mensaje="errorCarga"
    @reintentar="cargar"
  />
  <p
    v-else-if="aprobado"
    class="ok"
    role="status"
  >
    Coeficientes aprobados: cada bien ya tiene el suyo.
  </p>
  <section
    v-else-if="pendiente"
    class="aviso"
    aria-labelledby="titulo-aprobar"
  >
    <h2 id="titulo-aprobar">
      Falta un paso: aprobar los coeficientes
    </h2>
    <p>
      Mientras no los apruebe, los bienes quedan sin coeficiente: no podrán votar en asambleas ni liquidarse cuotas por
      coeficiente.
    </p>
    <p>
      {{ pendiente.coeficientes.length }} bienes con coeficiente. Suma:
      <strong>{{ coeficiente(pendiente.revision.suma) }}</strong>.
    </p>
    <template v-if="pendiente.revision.valido">
      <div
        v-if="puedeAprobar"
        class="botones"
      >
        <HudBoton @click="pedirAprobacion">
          Aprobar coeficientes
        </HudBoton>
      </div>
      <p v-else>
        Su usuario no puede aprobarlos: pídaselo a quien tenga el permiso de activar coeficientes.
      </p>
    </template>
    <template v-else>
      <p>
        Todavía no se pueden aprobar.
        <template v-if="diferenciaEnPorcentaje(pendiente.revision.diferencia)">
          {{ diferenciaEnPorcentaje(pendiente.revision.diferencia) }} para 100 %.
        </template>
        <template v-if="pendiente.revision.faltantes.length">
          Hay {{ pendiente.revision.faltantes.length }} bienes activos sin coeficiente.
        </template>
      </p>
      <div class="botones">
        <HudBoton
          variante="secundario"
          :a="rutaCoeficientes"
        >
          Corregir en Coeficientes
        </HudBoton>
      </div>
    </template>

    <HudDialogo
      v-model:abierto="confirmando"
      titulo="Aprobar los coeficientes"
    >
      <p>
        Quedan vigentes y cada bien toma el suyo. Después ya no se podrá revertir la carga, y para cambiarlos habrá que
        hacer un cuadro nuevo.
      </p>
      <p
        v-if="aprobar.error.value"
        class="error"
        role="alert"
      >
        {{ aprobar.error.value }}
      </p>
      <template #acciones>
        <HudBoton
          variante="fantasma"
          @click="confirmando = false"
        >
          Cancelar
        </HudBoton>
        <HudBoton
          :cargando="aprobar.cargando.value"
          @click="confirmar"
        >
          Aprobar
        </HudBoton>
      </template>
    </HudDialogo>
  </section>
</template>

<style scoped src="@/hud/estilos/modulo.css"></style>

<style scoped>
.aviso {
  gap: 10px;
}

p {
  margin: 0;
}
</style>
