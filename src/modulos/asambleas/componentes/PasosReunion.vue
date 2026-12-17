<script setup lang="ts">
/**
 * Iconos de gestión de una asamblea: solo los pasos que permite su estado y la cuenta, en el
 * orden del flujo, con el siguiente resaltado. Lo usan el listado y el detalle. Iniciar la
 * asamblea, cancelar y descargar la planilla se hacen aquí; lo demás abre su pantalla.
 */
import { computed, type Component, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { Reunion } from '@/api/tipos'
import { useAccion } from '@/composables/useAccion'
import ConfirmarConMotivo from '@/hud/componentes/ConfirmarConMotivo.vue'
import { useEntidad } from '@/stores/entidad'
import IReportes from '~icons/tabler/file-analytics'
import IActa from '~icons/tabler/file-certificate'
import IVotaciones from '~icons/tabler/checkbox'
import ICancelar from '~icons/tabler/ban'
import IResultados from '~icons/tabler/chart-bar'
import ITablero from '~icons/tabler/gauge'
import IVotoPresencial from '~icons/tabler/hand-stop'
import IOrden from '~icons/tabler/list-check'
import IConvocatoria from '~icons/tabler/mail-forward'
import IPreparar from '~icons/tabler/pencil'
import IIniciar from '~icons/tabler/player-play'
import IProyectar from '~icons/tabler/presentation'
import IPlanilla from '~icons/tabler/signature'
import IMesa from '~icons/tabler/user-check'
import { descargarPlanillaFirmas, transicionReunion } from '../api'
import { type IdPaso, pasosReunion } from '../reglas'

const props = defineProps<{ entidadId: string; reunion: Reunion }>()
const emit = defineEmits<{ cambio: [mensaje: string] }>()

const route = useRoute()
const router = useRouter()
const entidad = useEntidad()

const ICONOS: Record<IdPaso, Component> = {
  preparar: IPreparar,
  convocatoria: IConvocatoria,
  planilla: IPlanilla,
  iniciar: IIniciar,
  mesa: IMesa,
  tablero: ITablero,
  orden: IOrden,
  votaciones: IVotaciones,
  'voto-presencial': IVotoPresencial,
  proyeccion: IProyectar,
  resultados: IResultados,
  acta: IActa,
  reportes: IReportes,
  cancelar: ICancelar,
}
/** Pantalla de cada paso (y la parte de ella a la que baja). */
const DESTINO: Partial<Record<IdPaso, { accion: string; hash?: string }>> = {
  preparar: { accion: 'convocar' },
  convocatoria: { accion: 'convocar' },
  mesa: { accion: 'registro' },
  tablero: { accion: 'en-vivo' },
  orden: { accion: 'en-vivo', hash: '#orden-del-dia' },
  votaciones: { accion: 'en-vivo', hash: '#votaciones' },
  'voto-presencial': { accion: 'voto-presencial' },
  proyeccion: { accion: 'proyeccion' },
  resultados: { accion: 'resultados' },
  acta: { accion: 'acta' },
  reportes: { accion: 'reportes' },
}

const pasos = computed(() =>
  pasosReunion(props.reunion, {
    ver: entidad.tienePermiso('asambleas.ver'),
    convocar: entidad.tienePermiso('asambleas.convocar'),
    registrar: entidad.tienePermiso('asambleas.registrar'),
    conducir: entidad.tienePermiso('asambleas.conducir'),
    votar: entidad.tienePermiso('asambleas.votos.registrar'),
  }),
)
const ruta = (accion: string, hash?: string) => ({
  name: 'modulo',
  params: { ...route.params, accion, id: props.reunion.id },
  query: {},
  hash,
})
const destino = (id: IdPaso) => {
  const d = DESTINO[id]
  return d ? ruta(d.accion, d.hash) : null
}

const cancelando = ref(false)
const planilla = useAccion(() => descargarPlanillaFirmas(props.entidadId, props.reunion.id))
const iniciar = useAccion(() => transicionReunion(props.entidadId, props.reunion.id, 'abrir_registro'))
const cancelar = useAccion((_c, motivo: string) => transicionReunion(props.entidadId, props.reunion.id, 'cancelar', motivo))
const error = computed(() => planilla.error.value ?? iniciar.error.value)

async function hacer(id: IdPaso) {
  if (id === 'planilla') await planilla.ejecutar()
  else if (id === 'cancelar') cancelando.value = true
  else if (id === 'iniciar' && (await iniciar.ejecutar()).ok) await router.push(ruta('registro'))
}

async function confirmarCancelacion(motivo: string) {
  if (!(await cancelar.ejecutar(motivo)).ok) return
  cancelando.value = false
  emit('cambio', 'Reunión cancelada.')
}
</script>

<template>
  <nav
    class="pasos"
    :aria-label="`Gestión de «${reunion.titulo}»`"
  >
    <template
      v-for="p in pasos"
      :key="p.id"
    >
      <RouterLink
        v-if="destino(p.id)"
        :to="destino(p.id)!"
        class="paso"
        :class="{ siguiente: p.siguiente }"
      >
        <component
          :is="ICONOS[p.id]"
          aria-hidden="true"
        />
        <span>{{ p.etiqueta }}</span>
      </RouterLink>
      <button
        v-else
        type="button"
        class="paso"
        :class="{ siguiente: p.siguiente, peligro: p.id === 'cancelar' }"
        :disabled="planilla.cargando.value || iniciar.cargando.value"
        @click="hacer(p.id)"
      >
        <component
          :is="ICONOS[p.id]"
          aria-hidden="true"
        />
        <span>{{ p.etiqueta }}</span>
      </button>
    </template>
  </nav>
  <p
    v-if="error"
    class="error"
    role="alert"
  >
    {{ error }}
  </p>
  <ConfirmarConMotivo
    v-model:abierto="cancelando"
    titulo="Cancelar la reunión"
    accion="Cancelar la reunión"
    descripcion="Se avisa a los convocados. La reunión no se podrá reabrir: para hacerla, prepare una nueva."
    :cargando="cancelar.cargando.value"
    :error="cancelar.error.value"
    @confirmar="confirmarCancelacion"
  />
</template>

<style scoped>
.pasos {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  width: 100%;
}

.paso {
  display: grid;
  justify-items: center;
  align-content: start;
  gap: 4px;
  width: 84px;
  min-height: 56px;
  padding: 8px 4px;
  border: 1px solid var(--linea);
  background: transparent;
  color: var(--texto-2);
  font: inherit;
  font-size: 11px;
  line-height: 1.2;
  text-align: center;
  text-decoration: none;
  cursor: pointer;
}

.paso svg {
  font-size: 22px;
  color: var(--cian);
}

.paso:hover,
.paso:focus-visible {
  background: var(--superficie-alta);
  color: var(--texto);
}

.paso.siguiente {
  border-color: var(--cian);
  background: var(--cian-tenue);
  color: var(--texto);
}

.paso.peligro svg {
  color: var(--magenta);
}

.paso:disabled {
  cursor: progress;
  opacity: 0.6;
}

.error {
  width: 100%;
  margin: 0;
  color: var(--magenta);
}
</style>
