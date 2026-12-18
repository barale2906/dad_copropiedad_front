<script setup lang="ts">
/**
 * Registros que las personas enviaron desde la página pública (asambleas virtuales y mixtas), para
 * validarlos en la mesa: se compara lo que escribieron con el representante del padrón (documento
 * enmascarado) y se aprueba o se rechaza. Si el documento no es el del representante, entra como
 * apoderado y, según la asamblea, la mesa debe adjuntar el soporte del poder. Mientras el
 * registro no esté abierto no sale ningún mensaje: al abrirlo salen las confirmaciones.
 */
import { computed, onMounted, ref } from 'vue'
import { mensajeDeError } from '@/api/errores'
import type { FilaAutorregistro } from '@/api/tipos'
import { useAccion } from '@/composables/useAccion'
import { useAdjuntos } from '@/composables/useAdjuntos'
import { fechaHora } from '@/formato/fechas'
import ConfirmarConMotivo from '@/hud/componentes/ConfirmarConMotivo.vue'
import HudAdjuntos from '@/hud/componentes/HudAdjuntos.vue'
import HudBoton from '@/hud/componentes/HudBoton.vue'
import HudDialogo from '@/hud/componentes/HudDialogo.vue'
import HudInsignia from '@/hud/componentes/HudInsignia.vue'
import { useEntidad } from '@/stores/entidad'
import { aprobarAutorregistro, listarAutorregistros, rechazarAutorregistro } from '../api'

const props = defineProps<{ entidadId: string; reunionId: string; exigeSoporte: boolean; registroAbierto: boolean; autorizarTardio?: boolean }>()
const emit = defineEmits<{ cambio: [texto: string, aprobado: boolean] }>()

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
const errorSoporte = ref<string | null>(null)
const soporte = useAdjuntos(() => props.entidadId, 'personal')

const aprobar = useAccion(() => aprobarAutorregistro(props.entidadId, props.reunionId, aprobando.value?.id ?? '', soporte.ids()[0] ?? null, props.autorizarTardio ?? false))
const rechazar = useAccion((_c, f: FilaAutorregistro, motivo: string) => rechazarAutorregistro(props.entidadId, props.reunionId, f.id, motivo))

const ETIQUETA = { pendiente: 'Pendiente', aprobado: 'Aprobado', rechazado: 'Rechazado' } as const
const TONO = { pendiente: 'aviso', aprobado: 'exito', rechazado: 'peligro' } as const

/** Una fila cuyo documento coincide se aprueba con un toque; si no, se pide el soporte del poder. */
function pedirAprobar(f: FilaAutorregistro) {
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
  if (!f.documento_coincide && props.exigeSoporte && !soporte.ids().length) {
    errorSoporte.value = 'Esta asamblea exige el soporte escrito del poder.'
    return
  }
  errorSoporte.value = null
  const r = await aprobar.ejecutar()
  if (!r.ok) return
  aprobando.value = null
  emit(
    'cambio',
    `${f.nombre} aprobado para ${f.codigo_bien}.${props.registroAbierto ? '' : ' Recibirá la confirmación cuando se inicie la asamblea.'}`,
    true,
  )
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

onMounted(cargar)
defineExpose({ cargar })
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
          <HudBoton
            variante="secundario"
            :cargando="aprobar.cargando.value"
            @click="pedirAprobar(f)"
          >
            Aprobar<span class="solo-lector"> el registro de {{ f.codigo_bien }}</span>
          </HudBoton>
          <HudBoton
            variante="fantasma"
            @click="rechazando = f"
          >
            Rechazar<span class="solo-lector"> el registro de {{ f.codigo_bien }}</span>
          </HudBoton>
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
          {{ exigeSoporte ? 'Esta asamblea exige el soporte escrito.' : 'Puede adjuntar el soporte del poder.' }}
        </p>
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
