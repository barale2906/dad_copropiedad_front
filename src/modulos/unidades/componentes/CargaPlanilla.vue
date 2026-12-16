<script setup lang="ts">
/**
 * Carga por planilla sobre bienes que ya existen (censo, mascotas o vehículos): descargar la
 * plantilla → subir CSV o XLSX → vista previa con errores por fila → confirmar (todo o nada).
 */
import { computed, ref, useId } from 'vue'
import { mensajeDeError } from '@/api/errores'
import type { Importacion } from '@/api/tipos'
import { useAccion } from '@/composables/useAccion'
import FlujoDosPasos, { type PasoFlujo } from '@/hud/componentes/FlujoDosPasos.vue'
import HudBoton from '@/hud/componentes/HudBoton.vue'
import HudTabla from '@/hud/componentes/HudTabla.vue'
import TablaErroresImportacion from '@/hud/componentes/TablaErroresImportacion.vue'
import { useEntidad } from '@/stores/entidad'
import IDescargar from '~icons/tabler/download'
import type { Carga, VistaPreviaCarga } from '../cargas'

const props = defineProps<{ carga: Carga }>()

const entidad = useEntidad()
const idEntidad = computed(() => entidad.activa?.entidad_id ?? '')
const idCampo = useId()

const paso = ref<PasoFlujo>('editar')
const archivo = ref<File | null>(null)
const previa = ref<VistaPreviaCarga | null>(null)
const aplicada = ref<Importacion | null>(null)
const errorArchivo = ref<string | null>(null)
const errorPlantilla = ref<string | null>(null)

const filas = computed(() => (previa.value?.filas ?? []).map((f) => ({ ...f, id: f.fila ?? '' })))

const subir = useAccion((_c, planilla: File) => props.carga.previsualizar(idEntidad.value, planilla), {
  alExito: (r) => {
    previa.value = r
    paso.value = 'revisar'
  },
})
const confirmar = useAccion(
  (clave) => props.carga.confirmar(idEntidad.value, previa.value?.importacion.id ?? '', clave),
  {
    alExito: (r) => {
      aplicada.value = r
      paso.value = 'hecho'
    },
  },
)
const conErrores = computed(() => previa.value?.importacion.estado !== 'validada')
const error = computed(() => errorArchivo.value ?? subir.error.value ?? confirmar.error.value)

function elegir(e: Event) {
  archivo.value = (e.target as HTMLInputElement).files?.[0] ?? null
  errorArchivo.value = null
}

function previsualizar() {
  if (!archivo.value) {
    errorArchivo.value = 'Elija la planilla.'
    return
  }
  void subir.ejecutar(archivo.value)
}

async function plantilla() {
  errorPlantilla.value = null
  try {
    await props.carga.descargarPlantilla(idEntidad.value)
  } catch (e) {
    errorPlantilla.value = mensajeDeError(e)
  }
}
</script>

<template>
  <div class="importar">
    <p class="texto-2">
      {{ carga.descripcion }}
    </p>
    <FlujoDosPasos
      v-model:paso="paso"
      :cargando="subir.cargando.value || confirmar.cargando.value"
      :error="error"
      :bloqueado="conErrores"
      :accion="carga.accion"
      :repetible="false"
      @previsualizar="previsualizar"
      @confirmar="confirmar.ejecutar()"
    >
      <template #formulario>
        <p class="texto-2">
          Descargue la plantilla: trae los códigos de los bienes para elegirlos de una lista. Columnas:
        </p>
        <dl class="campos-planilla">
          <div v-for="[campo, explicacion] in carga.campos" :key="campo">
            <dt>
              <code>{{ campo }}</code>
            </dt>
            <dd>{{ explicacion }}</dd>
          </div>
        </dl>
        <HudBoton variante="secundario" @click="plantilla">
          <IDescargar aria-hidden="true" /> Descargar plantilla
        </HudBoton>
        <p v-if="errorPlantilla" class="error" role="alert">
          {{ errorPlantilla }}
        </p>
        <div class="archivo">
          <label :for="idCampo" class="rotulo">{{ carga.planilla }} (CSV o XLSX)</label>
          <input
            :id="idCampo"
            type="file"
            accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            @change="elegir"
          />
        </div>
      </template>

      <template #vista-previa>
        <template v-if="previa">
          <p>
            {{ previa.importacion.filas_validas }} de {{ previa.importacion.total_filas }} filas son
            válidas.
          </p>
          <TablaErroresImportacion
            v-if="previa.importacion.errores.length"
            :errores="previa.importacion.errores"
          />
          <template v-else>
            <p class="texto-2">{{ carga.anuncio(previa.importacion.resumen) }}</p>
            <HudTabla :filas="filas" :columnas="carga.columnas" clave="id" :titulo="carga.tituloTabla" />
          </template>
        </template>
      </template>

      <template #hecho>
        <p v-if="aplicada">{{ carga.resultado(aplicada.resumen) }}</p>
      </template>
    </FlujoDosPasos>
  </div>
</template>

<style scoped src="@/hud/estilos/modulo.css"></style>

<style scoped>
.importar {
  display: grid;
  gap: 16px;
}

.texto-2 {
  margin: 4px 0 0;
  color: var(--texto-2);
}

code {
  font-family: var(--fuente-mono);
  color: var(--cian);
}

.campos-planilla {
  display: grid;
  gap: 6px;
  margin: 0;
}

.campos-planilla div {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 10px;
}

.campos-planilla dt {
  min-width: 150px;
}

.campos-planilla dd {
  flex: 1 1 260px;
  margin: 0;
  color: var(--texto-2);
}

.archivo {
  display: grid;
  gap: 6px;
}

.archivo input {
  min-height: 44px;
  font-size: 16px;
}

.error {
  margin: 0;
  color: var(--magenta);
}
</style>
