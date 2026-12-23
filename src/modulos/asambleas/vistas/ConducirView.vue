<script setup lang="ts">
/**
 * Conducir la asamblea: tablero en vivo por WebSocket (quórum, punto en curso y preguntas
 * abiertas con su escrutinio; el backend dice si hay quórum), abrir el registro, instalar,
 * suspender, reanudar y cerrar; segunda convocatoria si no hubo quórum (art. 41), que se revisa y
 * se envía en un diálogo; foto del quórum para el acta, avance del orden del día (que también se
 * puede reordenar arrastrando los puntos pendientes) y las votaciones.
 */
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { mensajeDeError } from '@/api/errores'
import type { AccionReunion, DetalleReunion, EstadoPunto, Pregunta, PuntoOrdenDia, ResultadoConvocatoria } from '@/api/tipos'
import { useAccion } from '@/composables/useAccion'
import { useReordenar } from '@/composables/useReordenar'
import { fechaHora } from '@/formato/fechas'
import ConfirmarConMotivo from '@/hud/componentes/ConfirmarConMotivo.vue'
import HudBoton from '@/hud/componentes/HudBoton.vue'
import HudDialogo from '@/hud/componentes/HudDialogo.vue'
import HudEstado from '@/hud/componentes/HudEstado.vue'
import HudInsignia from '@/hud/componentes/HudInsignia.vue'
import HudPanel from '@/hud/componentes/HudPanel.vue'
import MedidorQuorum from '@/hud/componentes/MedidorQuorum.vue'
import { useEntidad } from '@/stores/entidad'
import IAbajo from '~icons/tabler/arrow-down'
import IArriba from '~icons/tabler/arrow-up'
import IAsa from '~icons/tabler/grip-vertical'
import { detalleReunion, estadoPunto, fotoQuorum, reordenarPuntos, transicionReunion } from '../api'
import ElegirReunion from '../componentes/ElegirReunion.vue'
import PreguntasReunion from '../componentes/PreguntasReunion.vue'
import SegundaConvocatoria from '../componentes/SegundaConvocatoria.vue'
import { ACCION_REUNION, accionesReunion, CONVOCATORIA, ESTADO_PUNTO, ESTADO_REUNION, umbralQuorum } from '../reglas'
import { TEXTO_CONEXION, useTableroEnVivo } from '../useTableroEnVivo'

const route = useRoute()
const router = useRouter()
const entidad = useEntidad()
const id = computed(() => entidad.activa?.entidad_id ?? '')
const zona = computed(() => entidad.zonaHoraria)
const reunionId = computed(() => (typeof route.params.id === 'string' ? route.params.id : ''))
const ruta = (accion: string, r = '') => ({ name: 'modulo', params: { ...route.params, accion, id: r }, query: {} })
const conduce = computed(() => entidad.tienePermiso('asambleas.conducir'))

const enVivo = useTableroEnVivo(() => id.value, () => reunionId.value)
const vivo = enVivo.tablero
const errorDetalle = ref<string | null>(null)
const detalle = ref<DetalleReunion | null>(null)
const estado = computed(() => (errorDetalle.value ? 'error' : enVivo.estado.value === 'listo' && !detalle.value ? 'cargando' : enVivo.estado.value))
const error = computed(() => errorDetalle.value ?? enVivo.error.value)
const enlaceResultados = (p: Pregunta) => ({ ...ruta('resultados', reunionId.value), query: { pregunta: p.id } })
/** Registro de votos en la sala: con una opción, llega listo para pasar los rótulos de quienes la votan. */
const enlaceVotos = (p: Pregunta, opcion?: string) => ({
  ...ruta('voto-presencial', reunionId.value),
  query: opcion ? { pregunta: p.id, modo: 'rotulo', opcion } : { pregunta: p.id },
})
const resultado = ref<string | null>(null)
const r = computed(() => vivo.value?.reunion ?? null)
const acciones = computed(() =>
  r.value ? accionesReunion(r.value.estado, { convocar: entidad.tienePermiso('asambleas.convocar'), conducir: conduce.value }) : [],
)
const sinQuorumEnRegistro = computed(() => r.value?.estado === 'en_registro' && !vivo.value?.hay_quorum)

// Confirmaciones
const cerrando = ref(false)
const cancelando = ref(false)
const transicion = useAccion((_c, accion: AccionReunion, motivo?: string) => transicionReunion(id.value, reunionId.value, accion, motivo), {
  alConflicto: () => cargar(),
})
const eligiendoSegunda = ref(false)
const foto = useAccion(() => fotoQuorum(id.value, reunionId.value))
const punto = useAccion((_c, p: PuntoOrdenDia, e: EstadoPunto) => estadoPunto(id.value, reunionId.value, p.id, e))
const reordenar = useAccion((_c, ids: string[]) => reordenarPuntos(id.value, reunionId.value, ids), { alConflicto: () => cargar() })
/** Los puntos pendientes se reordenan arrastrándolos mientras la reunión no ha terminado; los ya tratados no se mueven. */
const puedeReordenar = computed(() => (entidad.tienePermiso('asambleas.conducir') || entidad.tienePermiso('asambleas.convocar')) && !!r.value && !['cerrada', 'cancelada'].includes(r.value.estado))
const orden = useReordenar(() => detalle.value?.puntos ?? [], {
  puedeMover: (p) => puedeReordenar.value && p.estado === 'pendiente',
  guardar: async (ids) => {
    const res = await reordenar.ejecutar(ids)
    await cargar()
    return res.ok
  },
})
const HECHO: Record<AccionReunion, string> = {
  abrir_registro: 'Registro abierto: la mesa ya puede inscribir asistentes.',
  cerrar_registro: 'Registro cerrado: solo entra quien se autorice como tardío.',
  reabrir_registro: 'Registro reabierto.',
  instalar: 'Asamblea instalada.',
  suspender: 'Asamblea suspendida.',
  reanudar: 'Asamblea reanudada.',
  cerrar: 'Asamblea cerrada.',
  cancelar: 'Reunión cancelada.',
}

async function hacer(accion: AccionReunion, motivo?: string) {
  if (accion === 'cerrar' && !cerrando.value) {
    cerrando.value = true
    return
  }
  if (accion === 'cancelar' && motivo === undefined) {
    cancelando.value = true
    return
  }
  const res = await transicion.ejecutar(accion, motivo)
  cerrando.value = cancelando.value = false
  if (!res.ok) return
  resultado.value = HECHO[accion]
  await cargar()
}

async function alConvocarSegunda(res: ResultadoConvocatoria) {
  resultado.value = `Segunda convocatoria enviada para ${fechaHora(res.reunion.fecha_programada, zona.value)} (decide cualquier número de asistentes).`
  await router.push(ruta('reuniones', res.reunion.id))
}

async function tomarFoto() {
  const res = await foto.ejecutar()
  if (res.ok) resultado.value = `Quórum registrado para el acta: ${res.valor.porcentaje_coeficiente} % del coeficiente.`
}

async function avanzarPunto(p: PuntoOrdenDia, e: EstadoPunto) {
  if (!(await punto.ejecutar(p, e)).ok) return
  resultado.value = `«${p.titulo}»: ${ESTADO_PUNTO[e].texto.toLowerCase()}.`
  await cargar()
}

async function cargar() {
  if (!reunionId.value) return
  try {
    const [d] = await Promise.all([detalleReunion(id.value, reunionId.value), enVivo.recargar()])
    detalle.value = d
    errorDetalle.value = null
  } catch (e) {
    errorDetalle.value = mensajeDeError(e)
  }
}

// El listado enlaza directo al orden del día o a las votaciones: baja cuando ya hay datos.
watch(
  () => [estado.value === 'listo', route.hash] as const,
  async ([listo, hash]) => {
    if (!listo || !hash) return
    await nextTick()
    document.getElementById(hash.slice(1))?.scrollIntoView?.({ behavior: 'smooth' })
  },
)

watch(reunionId, () => {
  detalle.value = null
  errorDetalle.value = null
  resultado.value = null
  void cargar()
}, { immediate: true })
</script>

<template>
  <section aria-labelledby="titulo-conducir">
    <template v-if="reunionId">
      <HudEstado
        v-if="estado === 'cargando'"
        estado="cargando"
      />
      <HudEstado
        v-else-if="estado === 'error' || !vivo || !r || !detalle"
        estado="error"
        :mensaje="error ?? undefined"
        @reintentar="cargar"
      />
      <template v-else>
        <header class="encabezado">
          <div>
            <small>{{ CONVOCATORIA[r.convocatoria] }} · {{ fechaHora(r.fecha_programada, zona) }}</small>
            <h1 id="titulo-conducir">
              {{ r.titulo }}
            </h1>
          </div>
          <div class="estado-vivo">
            <HudInsignia :tono="ESTADO_REUNION[r.estado].tono">
              {{ ESTADO_REUNION[r.estado].texto }}
            </HudInsignia>
            <span
              class="conexion"
              :class="{ en: enVivo.enVivo.value }"
            >{{ TEXTO_CONEXION[enVivo.conexion.value] }}</span>
          </div>
        </header>
        <div class="botones">
          <HudBoton
            v-if="entidad.tienePermiso('asambleas.votos.registrar') && ['instalada', 'suspendida'].includes(r.estado)"
            :a="ruta('voto-presencial', r.id)"
          >
            Voto presencial
          </HudBoton>
          <HudBoton
            variante="secundario"
            :a="ruta('proyeccion', r.id)"
          >
            Proyectar en sala
          </HudBoton>
          <HudBoton
            v-if="r.estado === 'cerrada'"
            variante="secundario"
            :a="ruta('acta', r.id)"
          >
            Acta
          </HudBoton>
        </div>
        <p
          v-if="resultado"
          class="ok"
          role="status"
        >
          {{ resultado }}
        </p>
        <p
          v-for="e in [transicion.error.value, foto.error.value, punto.error.value, reordenar.error.value].filter(Boolean)"
          :key="e ?? ''"
          class="error"
          role="alert"
        >
          {{ e }}
        </p>

        <HudPanel
          etiqueta="Quórum"
          :resaltado="vivo.hay_quorum"
        >
          <MedidorQuorum
            :porcentaje-coeficiente="vivo.quorum.porcentaje_coeficiente"
            :unidades-presentes="vivo.quorum.unidades_presentes"
            :unidades-total="vivo.quorum.unidades_total"
            :asistentes="vivo.quorum.asistentes"
            :hay-quorum="vivo.hay_quorum"
            :umbral="umbralQuorum(r.convocatoria)"
          />
          <div
            v-if="acciones.length || conduce"
            class="botones acciones"
          >
            <HudBoton
              v-for="a in acciones"
              :key="a"
              :variante="a === 'cancelar' || a === 'cerrar' ? 'fantasma' : a === 'suspender' ? 'secundario' : 'primario'"
              :deshabilitado="a === 'instalar' && !vivo.hay_quorum"
              :cargando="transicion.cargando.value"
              @click="hacer(a)"
            >
              {{ ACCION_REUNION[a] }}
            </HudBoton>
            <HudBoton
              v-if="conduce && ['en_registro', 'instalada'].includes(r.estado)"
              variante="fantasma"
              :cargando="foto.cargando.value"
              @click="tomarFoto"
            >
              Registrar el quórum para el acta
            </HudBoton>
          </div>
          <p
            v-if="sinQuorumEnRegistro && conduce"
            class="texto-2"
          >
            Sin quórum no se puede instalar. Pasada la hora, puede convocar la reunión de segunda convocatoria (art. 41).
          </p>
          <HudBoton
            v-if="sinQuorumEnRegistro && entidad.tienePermiso('asambleas.convocar')"
            variante="secundario"
            @click="eligiendoSegunda = true"
          >
            Convocar la segunda reunión
          </HudBoton>
        </HudPanel>

        <HudPanel
          id="orden-del-dia"
          etiqueta="Orden del día"
        >
          <p
            v-if="vivo.punto_en_curso"
            class="texto-2"
          >
            En curso: <strong>{{ vivo.punto_en_curso }}</strong>
          </p>
          <ol
            class="lista"
            aria-label="Orden del día"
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
              <IAsa
                v-if="orden.puedeArrastrar(p)"
                class="asa"
                aria-hidden="true"
              />
              <span class="crece"><strong>{{ i + 1 }}. {{ p.titulo }}</strong></span>
              <HudInsignia :tono="ESTADO_PUNTO[p.estado].tono">
                {{ ESTADO_PUNTO[p.estado].texto }}
              </HudInsignia>
              <div
                v-if="puedeReordenar && p.estado === 'pendiente'"
                class="botones"
              >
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
              </div>
              <div
                v-if="conduce && r.estado === 'instalada'"
                class="botones"
              >
                <HudBoton
                  v-if="p.estado === 'pendiente' || p.estado === 'aplazado'"
                  variante="secundario"
                  :cargando="punto.cargando.value"
                  @click="avanzarPunto(p, 'en_curso')"
                >
                  Iniciar<span class="solo-lector"> «{{ p.titulo }}»</span>
                </HudBoton>
                <template v-if="p.estado === 'en_curso'">
                  <HudBoton
                    :cargando="punto.cargando.value"
                    @click="avanzarPunto(p, 'terminado')"
                  >
                    Terminar<span class="solo-lector"> «{{ p.titulo }}»</span>
                  </HudBoton>
                  <HudBoton
                    variante="fantasma"
                    :cargando="punto.cargando.value"
                    @click="avanzarPunto(p, 'aplazado')"
                  >
                    Aplazar<span class="solo-lector"> «{{ p.titulo }}»</span>
                  </HudBoton>
                </template>
              </div>
            </li>
          </ol>
        </HudPanel>

        <HudPanel
          v-if="r.estado !== 'convocada'"
          id="votaciones"
          etiqueta="Votaciones"
        >
          <PreguntasReunion
            :entidad-id="id"
            :reunion="r"
            :puntos="detalle.puntos"
            :en-vivo="vivo.preguntas_abiertas"
            :resultados="enlaceResultados"
            :votos="entidad.tienePermiso('asambleas.votos.registrar') ? enlaceVotos : undefined"
            @cambio="enVivo.recargar()"
          />
        </HudPanel>

        <SegundaConvocatoria
          v-model:abierto="eligiendoSegunda"
          :entidad-id="id"
          :reunion-id="r.id"
          :modalidad="r.modalidad"
          @convocada="alConvocarSegunda"
        />
        <HudDialogo
          v-model:abierto="cerrando"
          titulo="Cerrar la asamblea"
        >
          <p>Al cerrarla ya no se registran asistentes ni votos. Después se genera el acta.</p>
          <template #acciones>
            <HudBoton
              variante="fantasma"
              @click="cerrando = false"
            >
              Volver
            </HudBoton>
            <HudBoton
              :cargando="transicion.cargando.value"
              @click="hacer('cerrar')"
            >
              Cerrar la asamblea
            </HudBoton>
          </template>
        </HudDialogo>
        <ConfirmarConMotivo
          v-model:abierto="cancelando"
          titulo="Cancelar la reunión"
          accion="Cancelar la reunión"
          :cargando="transicion.cargando.value"
          :error="transicion.error.value"
          @confirmar="(m) => hacer('cancelar', m)"
        />
      </template>
    </template>

    <template v-else>
      <h1 id="titulo-conducir">
        Conducir una asamblea
      </h1>
      <ElegirReunion
        accion="en-vivo"
        :estados="['convocada', 'en_registro', 'instalada', 'suspendida']"
        etiqueta="Asambleas por conducir"
        vacio="No hay asambleas convocadas o en curso."
      />
    </template>
  </section>
</template>

<style scoped src="./asambleas.css"></style>
<style scoped>
.acciones {
  margin-top: 14px;
}

.acciones :deep(.hud-boton) {
  min-height: 52px;
}

.estado-vivo {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.conexion {
  color: var(--texto-2);
  font-size: 14px;
}

.conexion.en {
  color: var(--verde);
}
</style>
