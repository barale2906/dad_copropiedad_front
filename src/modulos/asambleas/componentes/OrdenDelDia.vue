<script setup lang="ts">
/**
 * Orden del día: agregar, editar y quitar puntos mientras la reunión está en borrador, y reordenarlos
 * arrastrándolos (o con «Subir» y «Bajar», que sirven con teclado y en pantallas táctiles) también
 * después de convocar. Los puntos que ya se trataron no se mueven.
 */
import { computed, ref } from 'vue'
import type { PuntoOrdenDia } from '@/api/tipos'
import { useAccion } from '@/composables/useAccion'
import { useReordenar } from '@/composables/useReordenar'
import HudBoton from '@/hud/componentes/HudBoton.vue'
import HudCampo from '@/hud/componentes/HudCampo.vue'
import HudInsignia from '@/hud/componentes/HudInsignia.vue'
import IAbajo from '~icons/tabler/arrow-down'
import IArriba from '~icons/tabler/arrow-up'
import IAsa from '~icons/tabler/grip-vertical'
import IQuitar from '~icons/tabler/trash'
import { borrarPunto, crearPunto, editarPunto, reordenarPuntos } from '../api'
import { ESTADO_PUNTO } from '../reglas'

const props = withDefaults(defineProps<{
  entidadId: string
  reunionId: string
  puntos: PuntoOrdenDia[]
  /** Agregar, editar y quitar puntos (solo en borrador). */
  editable: boolean
  /** Reordenarlos; por omisión, igual que `editable` (el valor `undefined` evita que Vue lo convierta en `false`). */
  reordenable?: boolean
}>(), { reordenable: undefined })
const emit = defineEmits<{ cambio: [] }>()

const titulo = ref('')
const descripcion = ref('')
const editando = ref<string | null>(null)
const tituloEdicion = ref('')

/** El orden de un punto nuevo es el siguiente al mayor (con huecos por puntos quitados, «cantidad + 1» chocaría). */
const siguienteOrden = computed(() => Math.max(0, ...props.puntos.map((p) => p.orden)) + 1)
const agregar = useAccion(() => crearPunto(props.entidadId, props.reunionId, siguienteOrden.value, titulo.value.trim(), descripcion.value.trim() || null))
const guardar = useAccion((_c, p: PuntoOrdenDia) => editarPunto(props.entidadId, props.reunionId, p))
const quitar = useAccion((_c, p: PuntoOrdenDia) => borrarPunto(props.entidadId, props.reunionId, p.id))
const reordenar = useAccion((_c, ids: string[]) => reordenarPuntos(props.entidadId, props.reunionId, ids), { alConflicto: () => emit('cambio') })
const puedeReordenar = computed(() => props.reordenable ?? props.editable)
const orden = useReordenar(() => props.puntos, {
  puedeMover: (p) => puedeReordenar.value && p.estado === 'pendiente',
  guardar: async (ids) => {
    const r = await reordenar.ejecutar(ids)
    emit('cambio')
    return r.ok
  },
})

async function nuevo() {
  if (!titulo.value.trim()) return
  if (!(await agregar.ejecutar()).ok) return
  titulo.value = descripcion.value = ''
  emit('cambio')
}

function editar(p: PuntoOrdenDia) {
  editando.value = p.id
  tituloEdicion.value = p.titulo
}

async function confirmarEdicion(p: PuntoOrdenDia) {
  if (!tituloEdicion.value.trim()) return
  if (!(await guardar.ejecutar({ ...p, titulo: tituloEdicion.value.trim() })).ok) return
  editando.value = null
  emit('cambio')
}

async function borrar(p: PuntoOrdenDia) {
  if ((await quitar.ejecutar(p)).ok) emit('cambio')
}
</script>

<template>
  <div class="campos">
    <p
      v-if="puntos.length === 0"
      class="texto-2"
    >
      Aún no hay puntos. Para convocar se necesita al menos uno.
    </p>
    <ol
      v-else
      class="lista"
      aria-label="Orden del día"
    >
      <li
        v-for="(p, i) in orden.visibles.value"
        :key="p.id"
        :draggable="orden.puedeArrastrar(p) && editando !== p.id"
        :class="{ arrastrando: orden.arrastrando.value === p.id, sobre: orden.sobre.value === p.id && orden.arrastrando.value !== p.id }"
        @dragstart="orden.alArrastrar($event, p)"
        @dragover="orden.alPasar($event, p)"
        @drop="orden.alSoltar($event, p)"
        @dragend="orden.alTerminar"
      >
        <IAsa
          v-if="orden.puedeArrastrar(p)"
          class="asa"
          aria-hidden="true"
        />
        <span class="numero">{{ i + 1 }}.</span>
        <span class="crece">
          <form
            v-if="editando === p.id"
            class="fila-edicion"
            @submit.prevent="confirmarEdicion(p)"
          >
            <HudCampo
              v-model="tituloEdicion"
              :etiqueta="`Título del punto ${i + 1}`"
              autocompletar="off"
            />
            <HudBoton
              tipo="submit"
              variante="secundario"
              :cargando="guardar.cargando.value"
            >Guardar</HudBoton>
          </form>
          <template v-else>
            <strong>{{ p.titulo }}</strong>
            <small v-if="p.descripcion">{{ p.descripcion }}</small>
          </template>
        </span>
        <HudInsignia
          v-if="!editable"
          :tono="ESTADO_PUNTO[p.estado].tono"
        >
          {{ ESTADO_PUNTO[p.estado].texto }}
        </HudInsignia>
        <div
          v-if="(editable || puedeReordenar) && editando !== p.id"
          class="botones"
        >
          <template v-if="puedeReordenar && p.estado === 'pendiente'">
            <HudBoton
              variante="fantasma"
              :deshabilitado="!orden.puedeSubir(p)"
              @click="orden.subir(p)"
            >
              <IArriba aria-hidden="true" /><span class="solo-lector">Subir «{{ p.titulo }}»</span>
            </HudBoton>
            <HudBoton
              variante="fantasma"
              :deshabilitado="!orden.puedeBajar(p)"
              @click="orden.bajar(p)"
            >
              <IAbajo aria-hidden="true" /><span class="solo-lector">Bajar «{{ p.titulo }}»</span>
            </HudBoton>
          </template>
          <HudBoton
            v-if="editable"
            variante="fantasma"
            @click="editar(p)"
          >
            Editar<span class="solo-lector"> «{{ p.titulo }}»</span>
          </HudBoton>
          <HudBoton
            v-if="editable"
            variante="fantasma"
            :cargando="quitar.cargando.value"
            @click="borrar(p)"
          >
            <IQuitar aria-hidden="true" /><span class="solo-lector">Quitar «{{ p.titulo }}»</span>
          </HudBoton>
        </div>
      </li>
    </ol>
    <p
      v-for="e in [agregar.error.value, guardar.error.value, quitar.error.value, reordenar.error.value].filter(Boolean)"
      :key="e ?? ''"
      class="error"
      role="alert"
    >
      {{ e }}
    </p>
    <form
      v-if="editable"
      class="campos"
      @submit.prevent="nuevo"
    >
      <HudCampo
        v-model="titulo"
        etiqueta="Punto nuevo"
        autocompletar="off"
        ayuda="Ejemplo: Verificación del quórum, Aprobación del presupuesto 2027."
      />
      <HudCampo
        v-model="descripcion"
        etiqueta="Descripción (opcional)"
        autocompletar="off"
      />
      <div class="botones">
        <HudBoton
          tipo="submit"
          variante="secundario"
          :cargando="agregar.cargando.value"
          :deshabilitado="!titulo.trim()"
        >
          Agregar punto
        </HudBoton>
      </div>
    </form>
  </div>
</template>

<style scoped src="../vistas/asambleas.css"></style>
<style scoped>
.numero {
  min-width: 24px;
  color: var(--texto-3);
}

.fila-edicion {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 8px;
}
</style>
