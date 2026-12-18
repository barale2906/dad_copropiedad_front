<script setup lang="ts">
/**
 * Videos de la proyección en bucle (los prepara quien convoca). Cada video del servidor se
 * descarga completo al abrir la pantalla y se reproduce desde un `blob:`: así el bucle no depende
 * de que el enlace firmado siga vivo ni de la red de la sala. Salen sin sonido (el navegador
 * bloquea el autoplay con sonido) hasta que se activa con el botón. Un video que no carga se
 * salta; sin ninguno reproducible, no se dibuja nada.
 */
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import type { VideoProyeccion } from '@/api/tipos'
import HudBoton from '@/hud/componentes/HudBoton.vue'
import { videosProyeccion } from '../api'

const props = defineProps<{ entidadId: string; reunionId: string }>()

interface Listo {
  id: string
  titulo: string
  fuente: string
  /** Se debe liberar con `URL.revokeObjectURL`. */
  blob: boolean
}

const listos = ref<Listo[]>([])
const actual = ref(0)
const sonido = ref(false)
const video = useTemplateRef<HTMLVideoElement>('video')
let vivo = true

async function preparar(v: VideoProyeccion): Promise<Listo | null> {
  if (v.origen === 'url') return { id: v.id, titulo: v.titulo, fuente: v.url, blob: false }
  try {
    const r = await fetch(v.url)
    if (!r.ok) return null
    return { id: v.id, titulo: v.titulo, fuente: URL.createObjectURL(await r.blob()), blob: true }
  } catch {
    return null
  }
}

async function cargar() {
  try {
    const lista = await videosProyeccion(props.entidadId, props.reunionId)
    const preparados: Listo[] = []
    for (const v of lista) {
      const p = await preparar(v)
      if (p) preparados.push(p)
    }
    if (!vivo) return liberar(preparados)
    listos.value = preparados
  } catch {
    // Sin permiso o sin red: la proyección sigue sin videos.
  }
}

function liberar(lista: Listo[]) {
  for (const l of lista) if (l.blob) URL.revokeObjectURL(l.fuente)
}

const fuente = computed(() => listos.value[actual.value] ?? null)
const solo = computed(() => listos.value.length === 1)

/** Pasa al siguiente (y vuelve al primero): la lista entera se repite. */
function siguiente() {
  if (listos.value.length > 1) actual.value = (actual.value + 1) % listos.value.length
  else void video.value?.play().catch(() => undefined)
}

/** Un video roto se saca de la lista para no quedarse trabado en él. */
function fallo() {
  const roto = listos.value[actual.value]
  if (!roto) return
  liberar([roto])
  listos.value = listos.value.filter((l) => l.id !== roto.id)
  actual.value = 0
}

onMounted(cargar)
onBeforeUnmount(() => {
  vivo = false
  liberar(listos.value)
})
</script>

<template>
  <figure
    v-if="fuente"
    class="bucle"
  >
    <video
      ref="video"
      :key="fuente.id"
      :src="fuente.fuente"
      :aria-label="`Video: ${fuente.titulo}`"
      :loop="solo"
      :muted="!sonido"
      autoplay
      playsinline
      @ended="siguiente"
      @error="fallo"
    />
    <figcaption>
      <span>{{ fuente.titulo }}</span>
      <HudBoton
        variante="fantasma"
        :aria-pressed="sonido"
        @click="sonido = !sonido"
      >
        {{ sonido ? 'Silenciar' : 'Activar el sonido' }}
      </HudBoton>
    </figcaption>
  </figure>
</template>

<style scoped>
.bucle {
  display: grid;
  gap: 8px;
  margin: 0;
}

.bucle video {
  width: 100%;
  max-height: 60vh;
  background: #000;
  object-fit: contain;
}

.bucle figcaption {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  color: var(--texto-2);
  font-size: clamp(14px, 1.6vw, 20px);
}
</style>
