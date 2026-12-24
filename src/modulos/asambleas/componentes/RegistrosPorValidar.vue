<script setup lang="ts">
/**
 * Registros que las personas adelantaron desde la página pública (toda asamblea con registro), para
 * validarlos en la mesa: se compara lo que escribieron con el representante del padrón (documento
 * enmascarado) y se aprueba o se rechaza. Si el documento no es el del representante, entra como
 * apoderado y, según la asamblea, la mesa debe adjuntar el soporte del poder o marcar que llegó
 * aparte. Mientras el registro no esté abierto no sale ningún mensaje: al abrirlo salen las
 * confirmaciones. Un registro pendiente se puede corregir desde la mesa (nombre, documento, celular
 * o correo mal escritos) antes de aprobarlo: el documento se vuelve a comparar con el del padrón.
 *
 * El quórum solo cuenta cuando la mesa registra a la persona presente: en una presencial aprobar es
 * eso (la persona está en la mesa); en una mixta la mesa elige entre «Aprobar en la sala» y
 * «Aprobar» (quien se conecta entra con su papeleta); en una virtual solo existe «Aprobar».
 */
import { computed, onMounted, ref } from 'vue'
import { mensajeDeError } from '@/api/errores'
import type { AutorizacionRegistro, FilaAutorregistro, Modalidad } from '@/api/tipos'
import { useAccion } from '@/composables/useAccion'
import { useAdjuntos } from '@/composables/useAdjuntos'
import { fechaHora } from '@/formato/fechas'
import ConfirmarConMotivo from '@/hud/componentes/ConfirmarConMotivo.vue'
import HudAdjuntos from '@/hud/componentes/HudAdjuntos.vue'
import HudAccion from '@/hud/componentes/HudAccion.vue'
import HudBoton from '@/hud/componentes/HudBoton.vue'
import HudDialogo from '@/hud/componentes/HudDialogo.vue'
import HudInsignia from '@/hud/componentes/HudInsignia.vue'
import { useEntidad } from '@/stores/entidad'
import { aprobarAutorregistro, listarAutorregistros, rechazarAutorregistro } from '../api'
import CorregirRegistro from './CorregirRegistro.vue'

const props = defineProps<{ entidadId: string; reunionId: string; modalidad: Modalidad; exigeSoporte: boolean; registroAbierto: boolean; autorizacionTardio?: AutorizacionRegistro | null }>()
const emit = defineEmits<{ cambio: [texto: string, aprobado: boolean]; fallo: [texto: string] }>()

const entidad = useEntidad()
const zona = computed(() => entidad.zonaHoraria)
const lista = ref<FilaAutorregistro[]>([])
const error = ref<string | null>(null)
const pendientes = computed(() => lista.value.filter((f) => f.estado === 'pendiente'))
const resueltos = computed(() => lista.value.filter((f) => f.estado !== 'pendiente'))

const aprobando = ref<FilaAutorregistro | null>(null)
const abiertoAprobar = computed({ get: () => !!aprobando.value, set: (si: boolean) => !si && (aprobando.value = null) })
const rechazando = ref<FilaAutorregistro | null>(null)
const abiertoRechazo = computed({ get: () => !!rechazando.value, set: (si: boolean) => !si && (rechazando.value = null) })
const corrigiendo = ref<FilaAutorregistro | null>(null)
const abiertoCorregir = computed({ get: () => !!corrigiendo.value, set: (si: boolean) => !si && (corrigiendo.value = null) })
const errorSoporte = ref<string | null>(null)
const soporteAparte = ref(false)
const soporte = useAdjuntos(() => props.entidadId, 'personal')
/** La aprobación en curso deja a la persona presente en la sala (cuenta para el quórum ya). */
const enSala = ref(false)
const presencial = computed(() => props.modalidad === 'presencial')
const mixta = computed(() => props.modalidad === 'mixta')

const aprobar = useAccion(() => aprobarAutorregistro(props.entidadId, props.reunionId, aprobando.value?.id ?? '', soporte.ids()[0] ?? null, { autorizacionTardio: props.autorizacionTardio ?? null, soporteAparte: soporteAparte.value, enSala: enSala.value }))
const rechazar = useAccion((_c, f: FilaAutorregistro, motivo: string) => rechazarAutorregistro(props.entidadId, props.reunionId, f.id, motivo))

const ETIQUETA = { pendiente: 'Pendiente', aprobado: 'Aprobado', rechazado: 'Rechazado' } as const
const TONO = { pendiente: 'aviso', aprobado: 'exito', rechazado: 'peligro' } as const

/** Una fila cuyo documento coincide se aprueba con un toque; si no, se pide el soporte del poder. */
function pedirAprobar(f: FilaAutorregistro, aLaSala: boolean) {
  enSala.value = aLaSala
  soporteAparte.value = false
  if (f.documento_coincide) {
    aprobando.value = f
    void confirmarAprobar()
    return
  }
  aprobando.value = f
  errorSoporte.value = null
  soporte.limpiar()
  aprobar.reiniciar()
}

async function confirmarAprobar() {
  const f = aprobando.value
  if (!f) return
  if (!f.documento_coincide && props.exigeSoporte && !soporte.ids().length && !soporteAparte.value) {
    errorSoporte.value = 'Esta asamblea exige el soporte del poder: adjúntelo o marque que se entregó aparte.'
    return
  }
  errorSoporte.value = null
  const r = await aprobar.ejecutar()
  if (!r.ok) {
    // Aprobada con un toque no hay diálogo donde mostrar el error: se avisa a quien la pidió.
    if (f.documento_coincide) {
      aprobando.value = null
      emit('fallo', aprobar.error.value ?? 'No se pudo aprobar el registro.')
    }
    return
  }
  aprobando.value = null
  emit(
    'cambio',
    enSala.value
      ? `${f.nombre} aprobado para ${f.codigo_bien} y presente en la sala: ya cuenta para el quórum.`
      : `${f.nombre} aprobado para ${f.codigo_bien}.${props.registroAbierto ? '' : ' Recibirá la confirmación cuando se inicie la asamblea.'}`,
    true,
  )
  await cargar()
}

async function alCorregir(f: FilaAutorregistro) {
  emit('cambio', `Datos del registro de ${f.codigo_bien} corregidos.`, false)
  await cargar()
}

async function confirmarRechazo(motivo: string) {
  const f = rechazando.value
  if (!f || !(await rechazar.ejecutar(f, motivo)).ok) return
  rechazando.value = null
  emit('cambio', `Registro de ${f.codigo_bien} rechazado: el inmueble quedó libre.`, false)
  await cargar()
}

async function cargar() {
  try {
    lista.value = await listarAutorregistros(props.entidadId, props.reunionId)
    error.value = null
  } catch (e) {
    error.value = mensajeDeError(e)
  }
}

/**
 * Aprueba un registro desde otra parte de la mesa (la búsqueda del padrón): con el documento que
 * coincide se aprueba con un toque; si no, abre el diálogo del poder.
 */
async function aprobarPorId(id: string, aLaSala: boolean) {
  await cargar()
  const f = pendientes.value.find((x) => x.id === id)
  if (!f) {
    emit('fallo', 'Ese registro ya no está pendiente: actualice la búsqueda.')
    return
  }
  pedirAprobar(f, aLaSala)
}

/** Abre la corrección de un registro pendiente desde otra parte de la mesa (la búsqueda del padrón). */
async function corregirPorId(id: string) {
  await cargar()
  const f = pendientes.value.find((x) => x.id === id)
  if (!f) {
    emit('fallo', 'Ese registro ya no está pendiente: actualice la búsqueda.')
    return
  }
  corrigiendo.value = f
}

/** Desde el diálogo del poder: el documento mal escrito se corrige en lugar de aprobar como apoderado. */
function corregirDesdeAprobacion() {
  corrigiendo.value = aprobando.value
  aprobando.value = null
}

onMounted(cargar)
defineExpose({ cargar, aprobarPorId, corregirPorId })
</script>

<template>
  <div class="campos">
    <p
      v-if="error || aprobar.error.value && !aprobando || rechazar.error.value"
      class="error"
      role="alert"
    >
      {{ error ?? aprobar.error.value ?? rechazar.error.value }}
    </p>
    <p class="texto-2">
      Compare lo que escribió la persona con el propietario del padrón.
      {{ registroAbierto ? 'Al aprobar, le sale la confirmación por WhatsApp.' : 'Mientras no se inicie la asamblea no se envía ningún mensaje.' }}
      Un registro pendiente no cuenta para el quórum: cuenta cuando la mesa lo aprueba con la persona en la sala{{ presencial ? '' : ' o cuando entra con su papeleta' }}.
    </p>
    <p
      v-if="(presencial || mixta) && !registroAbierto"
      class="texto-2"
    >
      Abra el registro para aprobar a quien está en la sala.
    </p>
    <p
      v-if="pendientes.length === 0"
      class="texto-2"
    >
      No hay registros por validar.
    </p>
    <ul
      v-else
      class="lista"
      aria-label="Registros por validar"
    >
      <li
        v-for="f in pendientes"
        :key="f.id"
      >
        <HudInsignia :tono="TONO[f.estado]">
          {{ ETIQUETA[f.estado] }}
        </HudInsignia>
        <span class="crece">
          <strong>{{ f.codigo_bien }} · {{ f.nombre }}</strong>
          <small>
            Documento escrito: {{ f.documento }} · Propietario en el padrón: {{ f.representante_nombre ?? 'sin representante' }}
            ({{ f.representante_documento ?? 'sin documento' }})
          </small>
          <small>
            {{ [f.telefono ? `Celular ${f.telefono}` : '', f.correo ?? ''].filter(Boolean).join(' · ') }} · {{ fechaHora(f.creado_en, zona) }}
          </small>
          <HudInsignia :tono="f.documento_coincide ? 'exito' : 'aviso'">
            {{ f.documento_coincide ? 'El documento coincide: entra como propietario' : 'El documento no coincide: entraría como apoderado' }}
          </HudInsignia>
        </span>
        <div class="botones">
          <HudAccion
            v-if="presencial || mixta"
            icono="aprobar"
            :cargando="aprobar.cargando.value"
            :deshabilitado="!registroAbierto"
            @click="pedirAprobar(f, true)"
          >
            Aprobar en la sala<span class="solo-lector"> el registro de {{ f.codigo_bien }}</span>
          </HudAccion>
          <HudAccion
            v-if="!presencial"
            icono="aprobar"
            :cargando="aprobar.cargando.value"
            @click="pedirAprobar(f, false)"
          >
            Aprobar<span class="solo-lector"> el registro de {{ f.codigo_bien }}</span>
          </HudAccion>
          <HudAccion
            icono="corregir"
            @click="corrigiendo = f"
          >
            Corregir datos<span class="solo-lector"> del registro de {{ f.codigo_bien }}</span>
          </HudAccion>
          <HudAccion
            icono="rechazar"
            @click="rechazando = f"
          >
            Rechazar<span class="solo-lector"> el registro de {{ f.codigo_bien }}</span>
          </HudAccion>
        </div>
      </li>
    </ul>
    <details v-if="resueltos.length">
      <summary>Resueltos ({{ resueltos.length }})</summary>
      <ul
        class="lista"
        aria-label="Registros resueltos"
      >
        <li
          v-for="f in resueltos"
          :key="f.id"
        >
          <HudInsignia :tono="TONO[f.estado]">
            {{ ETIQUETA[f.estado] }}
          </HudInsignia>
          <span class="crece"><strong>{{ f.codigo_bien }} · {{ f.nombre }}</strong><small v-if="f.motivo">{{ f.motivo }}</small></span>
        </li>
      </ul>
    </details>

    <HudDialogo
      v-model:abierto="abiertoAprobar"
      :titulo="aprobando ? `Aprobar a ${aprobando.nombre} como apoderado` : ''"
    >
      <template v-if="aprobando">
        <p>
          El documento escrito no es el del propietario de {{ aprobando.codigo_bien }}: entra con un poder.
          Si lo escribió mal, use «Corregir datos».
          {{ exigeSoporte ? 'Esta asamblea exige el soporte escrito.' : 'Puede adjuntar el soporte del poder.' }}
        </p>
        <label class="casilla">
          <input
            v-model="soporteAparte"
            type="checkbox"
          >
          El poder se entregó en físico o por WhatsApp (se verifica después)
        </label>
        <HudAdjuntos
          :adjuntos="soporte.adjuntos.value"
          :subiendo="soporte.subiendo.value"
          @subir="soporte.subir"
          @abrir="soporte.abrir"
          @quitar="soporte.quitar"
        />
        <p
          v-if="errorSoporte || aprobar.error.value || soporte.error.value"
          class="error"
          role="alert"
        >
          {{ errorSoporte ?? aprobar.error.value ?? soporte.error.value }}
        </p>
      </template>
      <template #acciones>
        <HudBoton
          variante="fantasma"
          @click="corregirDesdeAprobacion"
        >
          Corregir datos
        </HudBoton>
        <HudBoton
          variante="fantasma"
          @click="aprobando = null"
        >
          Cancelar
        </HudBoton>
        <HudBoton
          :cargando="aprobar.cargando.value"
          :deshabilitado="soporte.subiendo.value"
          @click="confirmarAprobar"
        >
          Aprobar
        </HudBoton>
      </template>
    </HudDialogo>
    <CorregirRegistro
      v-model:abierto="abiertoCorregir"
      :entidad-id="entidadId"
      :reunion-id="reunionId"
      :fila="corrigiendo"
      @corregido="alCorregir"
    />
    <ConfirmarConMotivo
      v-model:abierto="abiertoRechazo"
      titulo="Rechazar el registro"
      accion="Rechazar"
      :cargando="rechazar.cargando.value"
      :error="rechazar.error.value"
      :minimo="0"
      @confirmar="confirmarRechazo"
    />
  </div>
</template>

<style scoped src="../vistas/asambleas.css"></style>
<style scoped>
/* Frase larga: parte la línea en vez de ensanchar la tarjeta más que la pantalla (360 px). */
.crece > .hud-insignia {
  justify-self: start;
  white-space: normal;
}
</style>
