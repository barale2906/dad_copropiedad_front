<script setup lang="ts">
/**
 * Cargas anteriores de bienes privados y su reversión: se revisa qué se borraría y, si nada más
 * lo usa, se confirma con un motivo (todo o nada).
 */
import { computed, ref } from 'vue'
import type { Importacion, RevisionReversion } from '@/api/tipos'
import { useAccion } from '@/composables/useAccion'
import { useListado } from '@/composables/useListado'
import { fechaHora } from '@/formato/fechas'
import ConfirmarConMotivo from '@/hud/componentes/ConfirmarConMotivo.vue'
import HudBoton from '@/hud/componentes/HudBoton.vue'
import HudCargarMas from '@/hud/componentes/HudCargarMas.vue'
import HudEstado from '@/hud/componentes/HudEstado.vue'
import HudInsignia from '@/hud/componentes/HudInsignia.vue'
import { useEntidad } from '@/stores/entidad'
import { listarImportaciones, revertirImportacion, revisarReversion } from '../api'
import { ESTADO_IMPORTACION, textoDependencia, textoImpedimento } from '../importaciones'

const emit = defineEmits<{ revertida: [] }>()
const entidad = useEntidad()
const idEntidad = computed(() => entidad.activa?.entidad_id ?? '')

const cargas = useListado((despues) => listarImportaciones(idEntidad.value, despues))
const elegida = ref<Importacion | null>(null)
const revision = ref<RevisionReversion | null>(null)
const confirmando = ref(false)
const hecho = ref<string | null>(null)

const revisarla = useAccion((_c, carga: Importacion) => revisarReversion(idEntidad.value, carga.id))
const revertirla = useAccion((clave, carga: Importacion, motivo: string) =>
  revertirImportacion(idEntidad.value, carga.id, motivo, clave),
)

const descripcion = computed(() => {
  const r = revision.value?.registros
  if (!r) return ''
  const perdidos = r.editados ? ` Se perderán los cambios hechos a ${r.editados} registros después de la carga.` : ''
  return `Se borrarán ${r.bienes_privados} bienes, ${r.personas} personas, ${r.titulares} titulares, ${r.agrupaciones} agrupaciones y ${r.cuadros} cuadros de coeficientes. No se puede deshacer.${perdidos}`
})

async function pedirReversion(carga: Importacion) {
  elegida.value = carga
  revision.value = null
  hecho.value = null
  revertirla.reiniciar()
  const r = await revisarla.ejecutar(carga)
  if (!r.ok) return
  revision.value = r.valor
  confirmando.value = !r.valor.impedimento
}

async function revertir(motivo: string) {
  const carga = elegida.value
  if (!carga) return
  const r = await revertirla.ejecutar(carga, motivo)
  if (!r.ok) return
  confirmando.value = false
  hecho.value = `Carga revertida: se borraron ${r.valor.resumen.bienes_privados} bienes.`
  emit('revertida')
  await cargas.recargar()
}
</script>

<template>
  <section
    class="cargas"
    aria-labelledby="titulo-cargas"
  >
    <h2 id="titulo-cargas">
      Cargas anteriores
    </h2>
    <p
      v-if="hecho"
      class="ok"
      role="status"
    >
      {{ hecho }}
    </p>
    <HudEstado
      v-if="cargas.estado.value === 'cargando'"
      estado="cargando"
    />
    <HudEstado
      v-else-if="cargas.estado.value === 'error'"
      estado="error"
      :mensaje="cargas.error.value ?? undefined"
      :referencia="cargas.referencia.value"
      @reintentar="cargas.recargar()"
    />
    <HudEstado
      v-else-if="cargas.estado.value === 'vacio'"
      estado="vacio"
      mensaje="Todavía no se ha cargado ninguna planilla."
    />
    <ul
      v-else
      class="lista"
      aria-label="Cargas anteriores"
    >
      <li
        v-for="c in cargas.filas.value"
        :key="c.id"
      >
        <div class="crece">
          <strong>{{ fechaHora(c.creada_en, entidad.zonaHoraria) }}</strong>
          · {{ c.resumen.bienes_privados }} bienes
          <HudInsignia :tono="ESTADO_IMPORTACION[c.estado].tono">
            {{ ESTADO_IMPORTACION[c.estado].texto }}
          </HudInsignia>
          <small v-if="c.motivo_reversion">Motivo: {{ c.motivo_reversion }}</small>
          <div
            v-if="elegida?.id === c.id && revision?.impedimento"
            class="aviso"
            role="alert"
          >
            {{ textoImpedimento(revision.impedimento) }}
            <ul v-if="revision.dependencias.length">
              <li
                v-for="d in revision.dependencias"
                :key="d.concepto"
              >
                {{ textoDependencia(d) }}
              </li>
            </ul>
          </div>
          <p
            v-if="elegida?.id === c.id && revisarla.error.value"
            class="error"
            role="alert"
          >
            {{ revisarla.error.value }}
          </p>
        </div>
        <HudBoton
          v-if="c.estado === 'aplicada'"
          variante="secundario"
          :cargando="elegida?.id === c.id && revisarla.cargando.value"
          @click="pedirReversion(c)"
        >
          Revertir
        </HudBoton>
      </li>
    </ul>
    <HudCargarMas
      :hay-mas="cargas.hayMas.value"
      :cargando="cargas.cargando.value"
      @cargar="cargas.cargarMas()"
    />
    <ConfirmarConMotivo
      v-model:abierto="confirmando"
      titulo="Revertir la carga"
      accion="Borrar lo cargado"
      :descripcion="descripcion"
      :cargando="revertirla.cargando.value"
      :error="revertirla.error.value"
      @confirmar="revertir"
    />
  </section>
</template>

<style scoped src="@/hud/estilos/modulo.css"></style>

<style scoped>
.cargas {
  display: grid;
  gap: 12px;
}

h2 {
  margin: 0;
  font-size: 20px;
}

small {
  display: block;
  color: var(--texto-2);
}
</style>
