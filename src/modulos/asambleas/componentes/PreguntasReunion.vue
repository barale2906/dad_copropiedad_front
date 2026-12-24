<script setup lang="ts">
/**
 * Preguntas de una reunión: agregar, editar, quitar y reordenar (arrastrando, o con «Subir» y
 * «Bajar») las de borrador, antes o durante la asamblea, y, al conducir, abrir, cerrar o anular la
 * votación con su escrutinio en vivo. Las que ya se abrieron conservan su lugar. El escrutinio de
 * las abiertas llega del tablero (WebSocket) por `en-vivo`.
 */
import { computed, onMounted, ref, watch } from 'vue'
import { mensajeDeError } from '@/api/errores'
import type { AccionPregunta, NuevaPregunta, Pregunta, PreguntaEnVivo, PuntoOrdenDia, Reunion } from '@/api/tipos'
import { useAccion } from '@/composables/useAccion'
import { useReordenar } from '@/composables/useReordenar'
import { horaEn } from '@/formato/fechas'
import ConfirmarConMotivo from '@/hud/componentes/ConfirmarConMotivo.vue'
import EscrutinioPregunta from '@/hud/componentes/EscrutinioPregunta.vue'
import type { NombreAccion } from '@/hud/acciones'
import HudAccion from '@/hud/componentes/HudAccion.vue'
import HudBoton from '@/hud/componentes/HudBoton.vue'
import HudEstado from '@/hud/componentes/HudEstado.vue'
import HudInsignia from '@/hud/componentes/HudInsignia.vue'
import { useEntidad } from '@/stores/entidad'
import IRotulo from '~icons/tabler/barcode'
import IAsa from '~icons/tabler/grip-vertical'
import IMas from '~icons/tabler/plus'
import { asistentes as pedirAsistentes, borrarPregunta, cambiarPregunta, crearPregunta, editarPregunta, preguntas as pedirPreguntas, reordenarPreguntas } from '../api'
import { ACCION_PREGUNTA, accionesPregunta, avisoAlAbrir, ESTADO_PREGUNTA, maximoSelecciones, TIPO_PREGUNTA, textoRegla } from '../reglas'
import EditorPregunta from './EditorPregunta.vue'

const props = withDefaults(
  defineProps<{
    entidadId: string
    reunion: Reunion
    puntos?: PuntoOrdenDia[]
    /** Preguntas abiertas con su escrutinio en vivo (del tablero). */
    enVivo?: PreguntaEnVivo[]
    /** Enlace al escrutinio completo de una pregunta (si se omite, no se ofrece). */
    resultados?: (p: Pregunta) => object | null
    /** Enlace para registrar votos en la sala, con la opción cuyos rótulos se van a pasar (si se omite, no se ofrece). */
    votos?: (p: Pregunta, opcion?: string) => object
  }>(),
  { puntos: () => [], enVivo: () => [], resultados: undefined, votos: undefined },
)
const emit = defineEmits<{ cambio: [] }>()

const entidad = useEntidad()
const zona = computed(() => entidad.zonaHoraria)
const quien = computed(() => ({ convocar: entidad.tienePermiso('asambleas.convocar'), conducir: entidad.tienePermiso('asambleas.conducir') }))
const puedeAgregar = computed(() => (quien.value.convocar || quien.value.conducir) && !['cerrada', 'cancelada'].includes(props.reunion.estado))

const lista = ref<Pregunta[]>([])
const estado = ref<'cargando' | 'listo' | 'error'>('cargando')
const error = ref<string | null>(null)
const resultado = ref<string | null>(null)
/** `nueva`, el id de la que se edita o `null`. */
const editando = ref<string | null>(null)
const anulando = ref<Pregunta | null>(null)
const abiertoAnular = ref(false)

const escrutinios = computed(() => new Map(props.enVivo.map((x) => [x.pregunta.id, x.escrutinio])))
const enEdicion = computed(() => lista.value.find((p) => p.id === editando.value) ?? null)

const guardar = useAccion((clave, datos: NuevaPregunta) =>
  enEdicion.value ? editarPregunta(props.entidadId, props.reunion.id, enEdicion.value.id, datos) : crearPregunta(props.entidadId, props.reunion.id, datos, clave),
  { alConflicto: () => cargar() },
)
const quitar = useAccion((_c, p: Pregunta) => borrarPregunta(props.entidadId, props.reunion.id, p.id), { alConflicto: () => cargar() })
const cambiar = useAccion((_c, p: Pregunta, accion: AccionPregunta, motivo?: string) => cambiarPregunta(props.entidadId, props.reunion.id, p.id, accion, motivo), {
  alConflicto: () => cargar(),
})
const reordenar = useAccion((_c, ids: string[]) => reordenarPreguntas(props.entidadId, props.reunion.id, ids), { alConflicto: () => cargar() })
const orden = useReordenar(() => lista.value, {
  puedeMover: (p) => puedeAgregar.value && p.estado === 'borrador' && editando.value === null,
  guardar: async (ids) => {
    const r = await reordenar.ejecutar(ids)
    await cargar()
    emit('cambio')
    return r.ok
  },
})
const errorAccion = computed(() => quitar.error.value ?? cambiar.error.value ?? reordenar.error.value)

const HECHO: Record<AccionPregunta, string> = {
  abrir: 'Votación abierta.',
  cerrar: 'Votación cerrada: el escrutinio quedó guardado.',
  anular: 'Pregunta anulada.',
}

async function cargar() {
  try {
    lista.value = await pedirPreguntas(props.entidadId, props.reunion.id)
    error.value = null
    estado.value = 'listo'
  } catch (e) {
    error.value = mensajeDeError(e)
    estado.value = 'error'
  }
}

async function alGuardar(datos: NuevaPregunta) {
  const nueva = !enEdicion.value
  if (!(await guardar.ejecutar(datos)).ok) return
  resultado.value = nueva ? 'Pregunta agregada.' : 'Pregunta guardada.'
  editando.value = null
  await cargar()
  emit('cambio')
}

async function alQuitar(p: Pregunta) {
  if (!(await quitar.ejecutar(p)).ok) return
  resultado.value = 'Pregunta quitada.'
  await cargar()
  emit('cambio')
}

async function hacer(p: Pregunta, accion: AccionPregunta | 'editar' | 'eliminar', motivo?: string) {
  if (accion === 'editar') {
    editando.value = p.id
    return
  }
  if (accion === 'eliminar') return alQuitar(p)
  if (accion === 'anular' && motivo === undefined) {
    anulando.value = p
    abiertoAnular.value = true
    return
  }
  if (!(await cambiar.ejecutar(p, accion, motivo)).ok) return
  abiertoAnular.value = false
  resultado.value = HECHO[accion]
  if (accion === 'abrir') {
    // Si no se pueden contar los asistentes, queda el mensaje corto: la votación ya abrió.
    const presentes = await pedirAsistentes(props.entidadId, props.reunion.id).catch(() => null)
    if (presentes) resultado.value = avisoAlAbrir(presentes)
  }
  await cargar()
  emit('cambio')
}

const textoBoton = (a: AccionPregunta | 'editar' | 'eliminar') => (a === 'editar' ? 'Editar' : a === 'eliminar' ? 'Quitar' : ACCION_PREGUNTA[a])
const ICONO_ACCION: Record<AccionPregunta | 'editar' | 'eliminar', NombreAccion> = { abrir: 'iniciar', cerrar: 'bloquear', anular: 'anular', editar: 'editar', eliminar: 'quitar' }

onMounted(cargar)
watch(() => props.reunion.estado, () => void cargar())
// Una pregunta que se abre o cierra desde otra pantalla llega por el tablero.
watch(
  () => props.enVivo.map((x) => `${x.pregunta.id}:${x.pregunta.estado}`).join(),
  (ahora, antes) => {
    if (antes !== undefined && ahora !== antes) void cargar()
  },
)
defineExpose({ cargar })
</script>

<template>
  <div class="preguntas">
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
      <p
        v-if="resultado"
        class="ok"
        role="status"
      >
        {{ resultado }}
      </p>
      <p
        v-if="errorAccion"
        class="error"
        role="alert"
      >
        {{ errorAccion }}
      </p>
      <HudEstado
        v-if="!lista.length && editando === null"
        estado="vacio"
        mensaje="Todavía no hay preguntas para votar."
      />
      <ol
        v-else-if="lista.length"
        class="lista"
        aria-label="Preguntas"
      >
        <li
          v-for="(p, i) in orden.visibles.value"
          :key="p.id"
          :draggable="orden.puedeArrastrar(p)"
          :class="{ arrastrando: orden.arrastrando.value === p.id, sobre: orden.sobre.value === p.id && orden.arrastrando.value !== p.id }"
          @dragstart="orden.alArrastrar($event, p)"
          @dragover="orden.alPasar($event, p)"
          @drop="orden.alSoltar($event, p)"
          @dragend="orden.alTerminar"
        >
          <EditorPregunta
            v-if="editando === p.id"
            class="crece"
            :entidad-id="entidadId"
            :pregunta="p"
            :puntos="puntos"
            :busca-personas="entidad.tienePermiso('personas.ver')"
            :cargando="guardar.cargando.value"
            :error="guardar.error.value"
            @guardar="alGuardar"
            @cancelar="editando = null"
          />
          <template v-else>
            <IAsa
              v-if="orden.puedeArrastrar(p)"
              class="asa"
              aria-hidden="true"
            />
            <span class="crece">
              <strong>{{ i + 1 }}. {{ p.enunciado }}</strong>
              <small>
                {{ TIPO_PREGUNTA[p.tipo] }} · {{ p.tipo_voto === 'reservado' ? 'reservada' : 'nominal' }}
                <template v-if="p.tipo !== 'eleccion'"> · {{ textoRegla(p.regla_mayoria) }}</template>
                <template v-else> · {{ p.cupos }} cupo(s)</template>
                <template v-if="p.estado === 'abierta' && p.cierra_en"> · cierra a las {{ horaEn(p.cierra_en, zona) }}</template>
              </small>
            </span>
            <HudInsignia :tono="ESTADO_PREGUNTA[p.estado].tono">
              {{ ESTADO_PREGUNTA[p.estado].texto }}
            </HudInsignia>
            <EscrutinioPregunta
              v-if="p.estado === 'abierta' && escrutinios.get(p.id)"
              class="ancho"
              :escrutinio="escrutinios.get(p.id)!"
              :reservada="p.tipo_voto === 'reservado'"
              abierta
              :etiqueta="`Resultado parcial de «${p.enunciado}»`"
            />
            <div
              v-if="votos && p.estado === 'abierta' && reunion.estado === 'instalada'"
              class="ancho registrar"
              role="group"
              :aria-label="`Registrar votos de «${p.enunciado}»`"
            >
              <template v-if="maximoSelecciones(p) === 1">
                <p class="texto-2">
                  Registrar votos con rótulo: elija la opción y pase los rótulos de quienes la votan.
                </p>
                <div class="botones">
                  <HudBoton
                    v-for="o in p.opciones"
                    :key="o.id"
                    variante="secundario"
                    :a="votos(p, o.id)"
                  >
                    <IRotulo aria-hidden="true" /> <span class="solo-lector">Pasar rótulos por </span>{{ o.texto }}
                  </HudBoton>
                </div>
              </template>
              <HudBoton
                variante="fantasma"
                :a="votos(p)"
              >
                {{ maximoSelecciones(p) === 1 ? 'Registrar por asistente' : 'Registrar votos' }}
              </HudBoton>
            </div>
            <div class="botones">
              <template v-if="orden.puedeArrastrar(p)">
                <HudAccion
                  icono="subir"
                  :deshabilitado="!orden.puedeSubir(p)"
                  @click="orden.subir(p)"
                >
                  Subir<span class="solo-lector"> «{{ p.enunciado }}»</span>
                </HudAccion>
                <HudAccion
                  icono="bajar"
                  :deshabilitado="!orden.puedeBajar(p)"
                  @click="orden.bajar(p)"
                >
                  Bajar<span class="solo-lector"> «{{ p.enunciado }}»</span>
                </HudAccion>
              </template>
              <HudAccion
                v-for="a in accionesPregunta(p, reunion.estado, quien)"
                :key="a"
                :icono="ICONO_ACCION[a]"
                :principal="a === 'abrir' || a === 'cerrar'"
                :cargando="cambiar.cargando.value || quitar.cargando.value"
                @click="hacer(p, a)"
              >
                {{ textoBoton(a) }}<span class="solo-lector"> «{{ p.enunciado }}»</span>
              </HudAccion>
              <HudAccion
                v-if="resultados && p.estado !== 'borrador' && resultados(p)"
                icono="resultados"
                :a="resultados(p)!"
              >
                Escrutinio<span class="solo-lector"> de «{{ p.enunciado }}»</span>
              </HudAccion>
            </div>
          </template>
        </li>
      </ol>
      <EditorPregunta
        v-if="editando === 'nueva'"
        :entidad-id="entidadId"
        :puntos="puntos"
        :busca-personas="entidad.tienePermiso('personas.ver')"
        :cargando="guardar.cargando.value"
        :error="guardar.error.value"
        @guardar="alGuardar"
        @cancelar="editando = null"
      />
      <HudBoton
        v-else-if="puedeAgregar && editando === null"
        variante="secundario"
        @click="editando = 'nueva'"
      >
        <IMas aria-hidden="true" /> Agregar pregunta
      </HudBoton>
    </template>
    <ConfirmarConMotivo
      v-model:abierto="abiertoAnular"
      titulo="Anular la pregunta"
      accion="Anular la pregunta"
      descripcion="Los votos registrados no cuentan y la anulación queda en el acta."
      :cargando="cambiar.cargando.value"
      :error="cambiar.error.value"
      @confirmar="(m) => anulando && hacer(anulando, 'anular', m)"
    />
  </div>
</template>

<style scoped src="../vistas/asambleas.css"></style>
<style scoped>
.preguntas {
  display: grid;
  gap: 12px;
}

.ancho {
  flex: 1 1 100%;
}

.registrar {
  display: grid;
  gap: 8px;
  justify-items: start;
}
</style>
