<script setup lang="ts">
/**
 * Segunda convocatoria (art. 41) en un solo diálogo: muestra la fecha, la hora y el lugar que se
 * proponen para la nueva reunión, deja cambiarlos y, con un clic en «Convocar y enviar», crea la
 * reunión y la envía. Nada se crea ni se envía hasta ese clic: abrir el diálogo solo consulta la
 * propuesta.
 */
import { computed, ref, watch } from 'vue'
import { mensajeDeError } from '@/api/errores'
import type { Modalidad, ResultadoConvocatoria } from '@/api/tipos'
import { useAccion } from '@/composables/useAccion'
import { aLocal, aUtc } from '@/formato/fechas'
import HudBoton from '@/hud/componentes/HudBoton.vue'
import HudCampo from '@/hud/componentes/HudCampo.vue'
import HudDialogo from '@/hud/componentes/HudDialogo.vue'
import HudEstado from '@/hud/componentes/HudEstado.vue'
import HudFecha from '@/hud/componentes/HudFecha.vue'
import { useEntidad } from '@/stores/entidad'
import { proponerSegunda, segundaConvocatoria } from '../api'

const props = defineProps<{ entidadId: string; reunionId: string; modalidad: Modalidad }>()
const emit = defineEmits<{ convocada: [r: ResultadoConvocatoria] }>()
const abierto = defineModel<boolean>('abierto', { required: true })

const entidad = useEntidad()
const zona = computed(() => entidad.zonaHoraria)

const estado = ref<'cargando' | 'listo' | 'error'>('cargando')
const errorPropuesta = ref<string | null>(null)
const fecha = ref('')
const lugar = ref('')
const enlace = ref('')
const whatsapp = ref(true)
const correo = ref(true)
const intentado = ref(false)

const conLugar = computed(() => props.modalidad !== 'virtual')
const conEnlace = computed(() => props.modalidad === 'virtual' || props.modalidad === 'mixta')
const errorFecha = computed(() => (intentado.value && !fecha.value ? 'Elija la fecha y la hora.' : null))
const sinCanal = computed(() => !whatsapp.value && !correo.value)

const envio = useAccion(() =>
  segundaConvocatoria(
    props.entidadId,
    props.reunionId,
    { whatsapp: whatsapp.value, correo: correo.value },
    { fecha_programada: aUtc(fecha.value, zona.value), lugar: lugar.value.trim() || null, enlace_video: enlace.value.trim() || null },
  ),
)

async function cargar() {
  estado.value = 'cargando'
  try {
    const p = await proponerSegunda(props.entidadId, props.reunionId)
    fecha.value = aLocal(p.fecha_programada, zona.value)
    lugar.value = p.lugar ?? ''
    enlace.value = p.enlace_video ?? ''
    estado.value = 'listo'
  } catch (e) {
    errorPropuesta.value = mensajeDeError(e)
    estado.value = 'error'
  }
}

// Cada vez que se abre se consulta la propuesta de nuevo: lo escrito antes no se arrastra.
watch(abierto, (v) => {
  if (!v) return
  intentado.value = false
  whatsapp.value = correo.value = true
  envio.reiniciar()
  void cargar()
})

async function convocar() {
  intentado.value = true
  if (!fecha.value || sinCanal.value) return
  const res = await envio.ejecutar()
  if (!res.ok) return
  abierto.value = false
  emit('convocada', res.valor)
}
</script>

<template>
  <HudDialogo
    v-model:abierto="abierto"
    titulo="Convocar la segunda reunión"
  >
    <HudEstado
      v-if="estado === 'cargando'"
      estado="cargando"
    />
    <HudEstado
      v-else-if="estado === 'error'"
      estado="error"
      :mensaje="errorPropuesta ?? undefined"
      @reintentar="cargar"
    />
    <form
      v-else
      id="formulario-segunda"
      class="campos"
      novalidate
      @submit.prevent="convocar"
    >
      <p class="texto-2">
        Sin quórum en la primera reunión, la segunda se propone para el tercer día hábil siguiente a las 8:00 p. m. (art. 41), con el mismo
        orden del día y las mismas preguntas. Revise los datos, cámbielos si hace falta y envíe con un clic.
      </p>
      <HudFecha
        v-model="fecha"
        etiqueta="Fecha y hora"
        con-hora
        :error="errorFecha"
      />
      <HudCampo
        v-if="conLugar"
        v-model="lugar"
        etiqueta="Lugar"
        autocompletar="off"
      />
      <HudCampo
        v-if="conEnlace"
        v-model="enlace"
        etiqueta="Enlace de la videollamada"
        tipo="url"
        autocompletar="off"
      />
      <fieldset class="opciones-radio">
        <legend>Enviar la convocatoria por</legend>
        <label>
          <input
            v-model="whatsapp"
            type="checkbox"
          > WhatsApp
        </label>
        <label>
          <input
            v-model="correo"
            type="checkbox"
          > Correo electrónico
        </label>
      </fieldset>
      <p
        v-if="intentado && sinCanal"
        class="error"
        role="alert"
      >
        Elija al menos un canal.
      </p>
      <p
        v-if="envio.error.value"
        class="error"
        role="alert"
      >
        {{ envio.error.value }}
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
        v-if="estado === 'listo'"
        tipo="submit"
        form="formulario-segunda"
        :cargando="envio.cargando.value"
      >
        Convocar y enviar
      </HudBoton>
    </template>
  </HudDialogo>
</template>

<style scoped src="../vistas/asambleas.css"></style>
