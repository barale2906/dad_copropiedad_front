<script setup lang="ts">
/**
 * Videos de la proyección: cortos y propios (un MP4 o WebM del servidor, o una URL de la
 * entidad), que la pantalla de la sala repite en bucle mientras la gente se registra. No se
 * incrustan servicios de terceros.
 */
import { onMounted, ref } from 'vue'
import { mensajeDeError } from '@/api/errores'
import type { VideoProyeccion } from '@/api/tipos'
import { useAccion } from '@/composables/useAccion'
import HudAccion from '@/hud/componentes/HudAccion.vue'
import HudBoton from '@/hud/componentes/HudBoton.vue'
import HudCampo from '@/hud/componentes/HudCampo.vue'
import HudEstado from '@/hud/componentes/HudEstado.vue'
import HudInsignia from '@/hud/componentes/HudInsignia.vue'
import { agregarVideoUrl, quitarVideo, subirVideo, videosProyeccion } from '../api'
import { MAX_VIDEOS, MAX_VIDEO_MB, tamanoVideo } from '../reglas'

const props = defineProps<{ entidadId: string; reunionId: string; editable: boolean }>()

const estado = ref<'cargando' | 'listo' | 'error'>('cargando')
const error = ref<string | null>(null)
const lista = ref<VideoProyeccion[]>([])
const aviso = ref<string | null>(null)

const titulo = ref('')
const archivo = ref<File | null>(null)
const url = ref('')

const llena = () => lista.value.length >= MAX_VIDEOS

const subir = useAccion(() => subirVideo(props.entidadId, props.reunionId, archivo.value as File, titulo.value.trim() || archivo.value?.name || 'Video'))
const agregarUrl = useAccion(() => agregarVideoUrl(props.entidadId, props.reunionId, titulo.value.trim() || 'Video', url.value.trim()))
const quitar = useAccion((_c, id: string) => quitarVideo(props.entidadId, props.reunionId, id))

function elegir(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0] ?? null
  aviso.value = null
  if (f && f.size > MAX_VIDEO_MB * 1024 * 1024) {
    archivo.value = null
    aviso.value = `El video pesa ${tamanoVideo(f.size)}: el máximo es ${MAX_VIDEO_MB} MB.`
    return
  }
  archivo.value = f
}

async function agregarArchivo() {
  if (!archivo.value || !(await subir.ejecutar()).ok) return
  archivo.value = null
  titulo.value = ''
  aviso.value = 'Video subido.'
  await cargar()
}

async function agregarPorUrl() {
  if (!(await agregarUrl.ejecutar()).ok) return
  url.value = ''
  titulo.value = ''
  aviso.value = 'Video agregado.'
  await cargar()
}

async function sacar(v: VideoProyeccion) {
  if (!(await quitar.ejecutar(v.id)).ok) return
  aviso.value = `Se quitó «${v.titulo}».`
  await cargar()
}

async function cargar() {
  try {
    lista.value = await videosProyeccion(props.entidadId, props.reunionId)
    estado.value = 'listo'
  } catch (e) {
    error.value = mensajeDeError(e)
    estado.value = 'error'
  }
}

onMounted(cargar)
</script>

<template>
  <div class="campos">
    <p class="texto-2">
      Videos cortos que se repiten en bucle en la pantalla de la sala mientras la gente se registra (hasta {{ MAX_VIDEOS }}; MP4 o WebM de hasta
      {{ MAX_VIDEO_MB }} MB, o una dirección de su propio servidor). Salen sin sonido hasta que se active en la pantalla.
    </p>
    <HudEstado
      v-if="estado === 'cargando'"
      estado="cargando"
    />
    <HudEstado
      v-else-if="estado === 'error'"
      estado="error"
      :mensaje="error ?? undefined"
      @reintentar="cargar"
    />
    <template v-else>
      <ul
        v-if="lista.length"
        class="lista"
        aria-label="Videos de la proyección"
      >
        <li
          v-for="v in lista"
          :key="v.id"
        >
          <HudInsignia tono="neutro">
            {{ v.orden }}
          </HudInsignia>
          <span class="crece">
            <strong>{{ v.titulo }}</strong>
            <small>{{ v.origen === 'archivo' ? `Archivo del servidor · ${tamanoVideo(v.tamano_bytes ?? 0)}` : v.url }}</small>
          </span>
          <HudAccion
            v-if="editable"
            icono="quitar"
            :cargando="quitar.cargando.value"
            @click="sacar(v)"
          >
            Quitar<span class="solo-lector"> {{ v.titulo }}</span>
          </HudAccion>
        </li>
      </ul>
      <p
        v-else
        class="texto-2"
      >
        Sin videos.
      </p>
      <template v-if="editable">
        <p
          v-if="llena()"
          class="aviso"
        >
          La lista está llena: quite un video para agregar otro.
        </p>
        <template v-else>
          <HudCampo
            v-model="titulo"
            etiqueta="Título del video (opcional)"
            autocompletar="off"
          />
          <form
            class="filtros"
            aria-label="Subir un video"
            @submit.prevent="agregarArchivo"
          >
            <label class="campo">
              <span>Archivo de video (MP4 o WebM)</span>
              <input
                type="file"
                accept="video/mp4,video/webm"
                @change="elegir"
              >
            </label>
            <HudBoton
              tipo="submit"
              variante="secundario"
              :deshabilitado="!archivo"
              :cargando="subir.cargando.value"
            >
              Subir el video
            </HudBoton>
          </form>
          <form
            class="filtros"
            aria-label="Agregar un video por dirección"
            @submit.prevent="agregarPorUrl"
          >
            <HudCampo
              v-model="url"
              etiqueta="O la dirección del video (https://…)"
              tipo="url"
              autocompletar="off"
            />
            <HudBoton
              tipo="submit"
              variante="secundario"
              :deshabilitado="!url.trim()"
              :cargando="agregarUrl.cargando.value"
            >
              Agregar por dirección
            </HudBoton>
          </form>
        </template>
      </template>
    </template>
    <p
      v-if="aviso"
      class="ok"
      role="status"
    >
      {{ aviso }}
    </p>
    <p
      v-for="e in [subir.error.value, agregarUrl.error.value, quitar.error.value].filter(Boolean)"
      :key="e ?? ''"
      class="error"
      role="alert"
    >
      {{ e }}
    </p>
  </div>
</template>

<style scoped src="../vistas/asambleas.css"></style>
