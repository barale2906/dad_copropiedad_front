<script setup lang="ts">
/**
 * Importar bienes privados desde una planilla: descargar la plantilla → subir CSV o XLSX →
 * vista previa con errores por fila y la suma de coeficientes → confirmar (todo o nada). Crea
 * agrupaciones, bienes, titulares y un cuadro de coeficientes **borrador**, que se aprueba aquí
 * mismo. No admite cargas parciales: el archivo debe traer el 100 %. Debajo, las cargas
 * anteriores, que se pueden revertir.
 */
import { computed, ref, useId } from 'vue'
import { mensajeDeError } from '@/api/errores'
import type { Importacion, VistaPreviaBienes } from '@/api/tipos'
import { useAccion } from '@/composables/useAccion'
import { coeficiente } from '@/formato/decimales'
import FlujoDosPasos, { type PasoFlujo } from '@/hud/componentes/FlujoDosPasos.vue'
import HudBoton from '@/hud/componentes/HudBoton.vue'
import HudTabla from '@/hud/componentes/HudTabla.vue'
import TablaErroresImportacion from '@/hud/componentes/TablaErroresImportacion.vue'
import { useEntidad } from '@/stores/entidad'
import IDescargar from '~icons/tabler/download'
import { confirmarImportacionBienes, descargarPlantillaBienes, importarBienes } from '../api'
import { TIPO_BIEN } from '../bienes'
import { diferenciaEnPorcentaje, revisar } from '../coeficientes'
import AprobarCoeficientes from '../componentes/AprobarCoeficientes.vue'
import CargasAnteriores from '../componentes/CargasAnteriores.vue'

const entidad = useEntidad()
const idEntidad = computed(() => entidad.activa?.entidad_id ?? '')
const idCampo = useId()

const paso = ref<PasoFlujo>('editar')
const archivo = ref<File | null>(null)
const previa = ref<VistaPreviaBienes | null>(null)
const aplicada = ref<Importacion | null>(null)
const errorArchivo = ref<string | null>(null)
const errorPlantilla = ref<string | null>(null)
/** Cuántas cargas se han revertido: el aviso de aprobación se vuelve a consultar. */
const revertidas = ref(0)

const COLUMNAS = [
  { clave: 'fila', titulo: 'Fila', alinear: 'fin' as const },
  { clave: 'codigo', titulo: 'Bien' },
  { clave: 'agrupacion', titulo: 'Agrupación' },
  { clave: 'coeficiente', titulo: 'Coeficiente', alinear: 'fin' as const },
]
const filas = computed(() => (previa.value?.filas ?? []).map((f) => ({ ...f, id: String(f.fila) })))

const subir = useAccion((_c, planilla: File) => importarBienes(idEntidad.value, planilla), {
  alExito: (r) => {
    previa.value = r
    paso.value = 'revisar'
  },
})
const confirmar = useAccion((clave) => confirmarImportacionBienes(idEntidad.value, previa.value?.importacion.id ?? '', clave), {
  alExito: (r) => {
    aplicada.value = r
    paso.value = 'hecho'
  },
})
const conErrores = computed(() => previa.value?.importacion.estado !== 'validada')
/** Suma de los coeficientes del archivo frente a 100 %; `null` si ninguno viene. */
const suma = computed(() => {
  const valores = (previa.value?.filas ?? []).flatMap((f) => (f.coeficiente ? [f.coeficiente] : []))
  if (!valores.length) return null
  const { suma: total, diferencia } = revisar(valores)
  return {
    total: coeficiente(total),
    diferencia: diferenciaEnPorcentaje(diferencia),
    sinCoeficiente: (previa.value?.filas.length ?? 0) - valores.length,
  }
})
/** Un cuadro incompleto no se podría aprobar: no se deja cargar. */
const incompleto = computed(() => !!suma.value && (!!suma.value.diferencia || suma.value.sinCoeficiente > 0))
const bloqueado = computed(() => conErrores.value || incompleto.value)
const error = computed(() => errorArchivo.value ?? subir.error.value ?? confirmar.error.value)

function elegir(e: Event) {
  archivo.value = (e.target as HTMLInputElement).files?.[0] ?? null
  errorArchivo.value = null
}

function previsualizar() {
  if (!archivo.value) {
    errorArchivo.value = 'Elija la planilla con los bienes.'
    return
  }
  void subir.ejecutar(archivo.value)
}

async function plantilla() {
  errorPlantilla.value = null
  try {
    await descargarPlantillaBienes(idEntidad.value)
  } catch (e) {
    errorPlantilla.value = mensajeDeError(e)
  }
}
</script>

<template>
  <section
    class="importar"
    aria-labelledby="titulo-importar"
  >
    <header>
      <h1 id="titulo-importar">
        Importar planilla
      </h1>
      <p class="texto-2">
        Cargue de una vez los bienes privados, sus propietarios y sus coeficientes.
      </p>
    </header>
    <AprobarCoeficientes
      v-if="paso !== 'revisar'"
      :key="`${aplicada?.id}-${revertidas}`"
    />
    <FlujoDosPasos
      v-model:paso="paso"
      :cargando="subir.cargando.value || confirmar.cargando.value"
      :error="error"
      :bloqueado="bloqueado"
      accion="Crear los bienes"
      :repetible="false"
      @previsualizar="previsualizar"
      @confirmar="confirmar.ejecutar()"
    >
      <template #formulario>
        <p class="texto-2">
          Descargue la plantilla y conserve sus columnas, separadas por punto y coma. Solo <code>numero</code> (o
          <code>codigo</code>) es obligatoria; con propietario, también <code>documento</code>. El coeficiente es un
          porcentaje (<code>0,1755</code> = 0,1755 %), con o sin el signo <code>%</code>. Suba un solo archivo con
          todos los bienes: los coeficientes deben sumar 100 %. Cada
          copropietario va en su propia fila.
        </p>
        <HudBoton
          variante="secundario"
          @click="plantilla"
        >
          <IDescargar aria-hidden="true" /> Descargar plantilla
        </HudBoton>
        <p
          v-if="errorPlantilla"
          class="error"
          role="alert"
        >
          {{ errorPlantilla }}
        </p>
        <div class="archivo">
          <label
            :for="idCampo"
            class="rotulo"
          >Planilla (CSV o XLSX)</label>
          <input
            :id="idCampo"
            type="file"
            accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            @change="elegir"
          >
        </div>
      </template>

      <template #vista-previa>
        <template v-if="previa">
          <p>{{ previa.importacion.filas_validas }} de {{ previa.importacion.total_filas }} filas son válidas.</p>
          <TablaErroresImportacion
            v-if="previa.importacion.errores.length"
            :errores="previa.importacion.errores"
          />
          <template v-else>
            <p class="texto-2">
              Se crearán {{ previa.importacion.resumen.bienes_privados }} bienes,
              {{ previa.importacion.resumen.agrupaciones_nuevas }} agrupaciones nuevas y
              {{ previa.importacion.resumen.titulares }} titulares. Los coeficientes quedan en un cuadro
              <strong>borrador</strong> para revisar y activar.
            </p>
            <div
              v-if="suma"
              :class="incompleto ? 'aviso' : 'ok'"
              role="status"
            >
              Suma de los coeficientes del archivo: <strong>{{ suma.total }}</strong>.
              {{ suma.diferencia ? `${suma.diferencia} para 100 %.` : 'Cuadra con 100 %.' }}
              <template v-if="suma.sinCoeficiente">
                Hay {{ suma.sinCoeficiente }} bienes sin coeficiente.
              </template>
            </div>
            <p
              v-if="incompleto"
              class="error"
              role="alert"
            >
              No se puede cargar así: todos los bienes necesitan coeficiente y deben sumar 100 %. Corrija el archivo y
              vuelva a subirlo.
            </p>
            <HudTabla
              :filas="filas"
              :columnas="COLUMNAS"
              clave="id"
              titulo="Bienes que se crearán"
            >
              <template #celda-codigo="{ fila }">
                {{ fila.codigo }} · {{ TIPO_BIEN[fila.tipo] }}
              </template>
              <template #celda-agrupacion="{ fila }">
                {{ fila.agrupacion ?? '—' }}{{ fila.agrupacion_nueva ? ' (nueva)' : '' }}
              </template>
              <template #celda-coeficiente="{ fila }">
                {{ fila.coeficiente ? coeficiente(fila.coeficiente) : '—' }}
              </template>
            </HudTabla>
          </template>
        </template>
      </template>

      <template #hecho>
        <p v-if="aplicada">
          Listo: se crearon {{ aplicada.resumen.bienes_privados }} bienes y {{ aplicada.resumen.titulares }} titulares.
          <template v-if="aplicada.resumen.cuadro_borrador_id">
            <strong>Falta aprobar los coeficientes</strong>, arriba en esta misma pantalla.
          </template>
          <template v-else>
            El archivo no traía coeficientes: cárguelos en <strong>Coeficientes</strong> antes de convocar asambleas.
          </template>
        </p>
      </template>
    </FlujoDosPasos>
    <CargasAnteriores
      v-if="paso !== 'revisar'"
      :key="aplicada?.id"
      @revertida="revertidas += 1"
    />
  </section>
</template>

<style scoped src="@/hud/estilos/modulo.css"></style>

<style scoped>
.importar {
  display: grid;
  gap: 16px;
}

h1 {
  font-size: clamp(24px, 3.5vw, 34px);
}

.texto-2 {
  margin: 4px 0 0;
  color: var(--texto-2);
}

code {
  font-family: var(--fuente-mono);
  color: var(--cian);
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
