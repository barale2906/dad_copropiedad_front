<script setup lang="ts">
/**
 * Recibo de la convocatoria (enlace personal del correo, `X-Recibo`): el correo no tiene acuse
 * de lectura, así que la persona confirma aquí que la recibió. Abrir el enlace solo muestra la
 * convocatoria (los escáneres de correo abren enlaces); confirma el botón.
 */
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { tomarCredencial } from '@/api/credencial-externa'
import { mensajeDeError } from '@/api/errores'
import { confirmarReciboConvocatoria, enlaceNoValido, reciboConvocatoria } from '@/api/publico'
import type { ReciboConvocatoria } from '@/api/tipos'
import { useAccion } from '@/composables/useAccion'
import { enlaceSeguro } from '@/formato/directorio'
import { fechaHora } from '@/formato/fechas'
import HudBoton from '@/hud/componentes/HudBoton.vue'
import HudEstado from '@/hud/componentes/HudEstado.vue'
import HudPanel from '@/hud/componentes/HudPanel.vue'
import EnlaceNoValido from './EnlaceNoValido.vue'
import MarcoPublico from './MarcoPublico.vue'

/** Las copropiedades son de Colombia: la fecha de la convocatoria se muestra en su hora. */
const ZONA = 'America/Bogota'

const route = useRoute()
const id = String(route.params.copropiedadId ?? '')

const datos = ref<ReciboConvocatoria | null>(null)
const estado = ref<'cargando' | 'listo' | 'error' | 'enlace'>('cargando')
const error = ref<string | null>(null)
const video = computed(() => enlaceSeguro(datos.value?.enlace_video))

const confirmar = useAccion(() => confirmarReciboConvocatoria(id), {
  alExito: (r) => {
    datos.value = r
  },
})

async function cargar() {
  estado.value = 'cargando'
  try {
    datos.value = await reciboConvocatoria(id)
    estado.value = 'listo'
  } catch (e) {
    estado.value = enlaceNoValido(e) ? 'enlace' : 'error'
    error.value = mensajeDeError(e)
  }
}

onMounted(() => {
  if (!tomarCredencial('recibo')) estado.value = 'enlace'
  else void cargar()
})
</script>

<template>
  <MarcoPublico
    titulo="Convocatoria"
    :subtitulo="datos?.copropiedad"
  >
    <EnlaceNoValido
      v-if="estado === 'enlace'"
      quien="a la administración de su conjunto"
    />
    <HudEstado
      v-else-if="estado === 'cargando'"
      estado="cargando"
    />
    <HudEstado
      v-else-if="estado === 'error'"
      estado="error"
      :mensaje="error ?? undefined"
      @reintentar="cargar"
    />
    <template v-else-if="datos">
      <HudPanel etiqueta="Reunión convocada">
        <p class="titulo">
          {{ datos.titulo }}
        </p>
        <p>{{ fechaHora(datos.fecha_programada, ZONA) }}</p>
        <p v-if="datos.lugar">
          {{ datos.lugar }}
        </p>
        <a
          v-if="video"
          :href="video"
          target="_blank"
          rel="noopener noreferrer"
        >Enlace de la videollamada<span class="solo-lector"> (se abre en otra pestaña)</span></a>
      </HudPanel>

      <HudPanel
        v-if="datos.recibido_en"
        etiqueta="Recibido"
        resaltado
      >
        <p
          class="ok"
          role="status"
        >
          Quedó registrado que recibió la convocatoria el {{ fechaHora(datos.recibido_en, ZONA) }}. Gracias.
        </p>
      </HudPanel>
      <template v-else>
        <p>Confirme que recibió esta convocatoria. Así la administración sabe que le llegó.</p>
        <HudBoton
          bloque
          :cargando="confirmar.cargando.value"
          @click="confirmar.ejecutar()"
        >
          Confirmo que recibí la convocatoria
        </HudBoton>
        <p
          v-if="confirmar.error.value"
          class="error"
          role="alert"
        >
          {{ confirmar.error.value }}
        </p>
      </template>
    </template>
  </MarcoPublico>
</template>

<style scoped>
.titulo {
  margin: 0;
  font-size: 19px;
  font-weight: 600;
}

.ok {
  margin: 0;
  font-weight: 600;
}

.error {
  margin: 0;
  color: var(--magenta);
}
</style>
