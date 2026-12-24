<script setup lang="ts">
/**
 * Residentes de un bien: registrar, terminar y autorizar las reservas del
 * arrendatario cuando la política del recurso lo exige. Con `censo.editar`.
 */
import { computed, onMounted, ref } from 'vue'
import { mensajeDeError } from '@/api/errores'
import type { CalidadResidencia, Persona, Residencia } from '@/api/tipos'
import { useAccion } from '@/composables/useAccion'
import { fecha } from '@/formato/fechas'
import HudAccion from '@/hud/componentes/HudAccion.vue'
import HudBoton from '@/hud/componentes/HudBoton.vue'
import HudCampo from '@/hud/componentes/HudCampo.vue'
import HudDialogo from '@/hud/componentes/HudDialogo.vue'
import HudEstado from '@/hud/componentes/HudEstado.vue'
import HudInsignia from '@/hud/componentes/HudInsignia.vue'
import HudSelector from '@/hud/componentes/HudSelector.vue'
import HudTabla from '@/hud/componentes/HudTabla.vue'
import { useEntidad } from '@/stores/entidad'
import IMas from '~icons/tabler/plus'
import {
  autorizarReservas,
  registrarResidencia,
  residencias,
  terminarResidencia,
  titulares,
} from '../api'
import { CALIDAD } from '../censo'
import EditarPersona from './EditarPersona.vue'

const props = defineProps<{ bienId: string }>()

const entidad = useEntidad()
const id = computed(() => entidad.activa?.entidad_id ?? '')
const zona = computed(() => entidad.zonaHoraria)
const editable = computed(() => entidad.tienePermiso('censo.editar'))
const editaPersonas = computed(
  () => entidad.tienePermiso('personas.ver') && entidad.tienePermiso('personas.editar'),
)
const editandoPersona = ref('')

const estado = ref<'cargando' | 'listo' | 'error'>('cargando')
const error = ref<string | null>(null)
const lista = ref<Residencia[]>([])
const resultado = ref<string | null>(null)

const columnas = [
  { clave: 'persona', titulo: 'Residente' },
  { clave: 'calidad', titulo: 'Calidad' },
  { clave: 'acciones', titulo: 'Acciones', alinear: 'fin' as const },
]
const opcionesCalidad = (Object.keys(CALIDAD) as CalidadResidencia[]).map((valor) => ({ valor, etiqueta: CALIDAD[valor] }))

// Registrar
const registrando = ref(false)
const nombre = ref('')
const documento = ref('')
const telefono = ref('')
const correo = ref('')
const calidad = ref<CalidadResidencia>('tenedor')
const responsable = ref(false)
const intentado = ref(false)
const errorForm = computed(() => {
  if (!intentado.value) return null
  if (!nombre.value.trim() || !documento.value.trim()) return 'Escriba el nombre y el documento del residente.'
  return null
})
/** A un arrendatario lo autoriza el propietario que representa al bien. */
async function representante(): Promise<string | null> {
  if (calidad.value !== 'tenedor' || !entidad.tienePermiso('titulares.ver')) return null
  const vigentes = (await titulares(id.value, props.bienId)).filter(
    (t) => !t.titularidad.vigente_hasta,
  )
  return (
    (vigentes.find((t) => t.titularidad.es_representante) ?? vigentes[0])?.titularidad.persona_id ??
    null
  )
}

const registrar = useAccion(async (clave) =>
  registrarResidencia(
    id.value,
    {
      bien_privado_id: props.bienId,
      autorizado_por: await representante(),
      calidad: calidad.value,
      es_responsable: responsable.value,
      persona: {
        nombre: nombre.value.trim(),
        documento: documento.value.trim(),
        telefono: telefono.value.trim() || null,
        correo: correo.value.trim() || null,
      },
    },
    clave,
  ),
)

function abrirRegistro() {
  nombre.value = documento.value = telefono.value = correo.value = ''
  calidad.value = 'tenedor'
  responsable.value = false
  intentado.value = false
  registrar.reiniciar()
  registrando.value = true
}

async function enviar() {
  intentado.value = true
  if (errorForm.value) return
  const r = await registrar.ejecutar()
  if (!r.ok) return
  registrando.value = false
  lista.value = [...lista.value, r.valor]
  resultado.value = `${r.valor.persona.nombre} quedó registrado como residente.`
}

// Terminar y autorizar
const elegida = ref<Residencia | null>(null)
const terminando = ref(false)
const terminar = useAccion(() => terminarResidencia(id.value, elegida.value?.id ?? ''))
const autorizar = useAccion((_c, r: Residencia, si: boolean) => autorizarReservas(id.value, r.id, si))

function abrirTerminar(r: Residencia) {
  elegida.value = r
  terminar.reiniciar()
  terminando.value = true
}

async function confirmarTerminar() {
  const r = elegida.value
  if (!r || !(await terminar.ejecutar()).ok) return
  terminando.value = false
  lista.value = lista.value.filter((x) => x.id !== r.id)
  resultado.value = `${r.persona.nombre} ya no figura como residente.`
}

function personaGuardada(p: Persona) {
  lista.value = lista.value.map((r) =>
    r.persona.id === p.id
      ? {
          ...r,
          persona: {
            ...r.persona,
            nombre: p.nombre,
            documento: p.documento,
            telefono: p.telefono,
            correo: p.correo,
          },
        }
      : r,
  )
  resultado.value = 'Datos actualizados.'
}

async function alternarAutorizacion(r: Residencia) {
  elegida.value = r
  const si = !r.autorizado_por
  if (!(await autorizar.ejecutar(r, si)).ok) return
  lista.value = lista.value.map((x) => (x.id === r.id ? { ...x, autorizado_por: si ? 'administracion' : null } : x))
  resultado.value = si ? `${r.persona.nombre} ya puede reservar zonas comunes.` : `Se retiró la autorización de reservas de ${r.persona.nombre}.`
}

async function cargar() {
  estado.value = 'cargando'
  try {
    lista.value = await residencias(id.value, props.bienId)
    estado.value = 'listo'
  } catch (e) {
    error.value = mensajeDeError(e)
    estado.value = 'error'
  }
}

onMounted(cargar)
</script>

<template>
  <div class="panel-censo">
    <div
      v-if="editable"
      class="barra"
    >
      <HudBoton
        variante="secundario"
        @click="abrirRegistro"
      >
        <IMas aria-hidden="true" /> Registrar residente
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
      v-if="autorizar.error.value"
      class="error"
      role="alert"
    >
      {{ autorizar.error.value }}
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
    <HudEstado
      v-else-if="lista.length === 0"
      estado="vacio"
      mensaje="No hay residentes registrados."
    />
    <HudTabla
      v-else
      :filas="lista"
      :columnas="columnas"
      clave="id"
      titulo="Residentes"
    >
      <template #celda-persona="{ fila }">
        <span class="celda">
          <strong>{{ fila.persona.nombre }}</strong>
          <small>Desde {{ fecha(fila.vigente_desde, zona) }}{{ fila.es_responsable ? ' · responsable' : '' }}</small>
        </span>
      </template>
      <template #celda-calidad="{ fila }">
        <span class="celda">
          {{ CALIDAD[fila.calidad] }}
          <HudInsignia
            v-if="fila.calidad === 'tenedor'"
            :tono="fila.autorizado_por ? 'exito' : 'neutro'"
          >
            {{ fila.autorizado_por ? 'Puede reservar' : 'Sin autorización para reservar' }}
          </HudInsignia>
        </span>
      </template>
      <template #celda-acciones="{ fila }">
        <HudAccion
          v-if="editaPersonas"
          icono="editar"
          @click="editandoPersona = fila.persona.id"
        >
          Editar datos<span class="solo-lector"> de {{ fila.persona.nombre }}</span>
        </HudAccion>
        <template v-if="editable">
          <HudAccion
            v-if="fila.calidad === 'tenedor'"
            :icono="fila.autorizado_por ? 'quitar' : 'calendario'"
            :cargando="autorizar.cargando.value && elegida?.id === fila.id"
            @click="alternarAutorizacion(fila)"
          >
            {{ fila.autorizado_por ? 'Retirar reservas' : 'Autorizar reservas' }}<span class="solo-lector"> de {{ fila.persona.nombre }}</span>
          </HudAccion>
          <HudAccion
            icono="terminar"
            @click="abrirTerminar(fila)"
          >
            Terminar<span class="solo-lector"> la residencia de {{ fila.persona.nombre }}</span>
          </HudAccion>
        </template>
      </template>
    </HudTabla>

    <EditarPersona
      v-model:persona="editandoPersona"
      @guardada="personaGuardada"
    />

    <HudDialogo
      v-model:abierto="registrando"
      titulo="Registrar residente"
    >
      <div class="campos">
        <form
          id="formulario-residente"
          class="campos"
          novalidate
          @submit.prevent="enviar"
        >
          <HudCampo
            v-model="nombre"
            etiqueta="Nombre completo"
            requerido
          />
          <HudCampo
            v-model="documento"
            etiqueta="Documento"
            requerido
          />
          <HudCampo
            v-model="telefono"
            etiqueta="Teléfono (opcional)"
            tipo="tel"
          />
          <HudCampo
            v-model="correo"
            etiqueta="Correo (opcional)"
            tipo="email"
          />
          <HudSelector
            v-model="calidad"
            etiqueta="Calidad"
            :opciones="opcionesCalidad"
          />
          <label class="casilla">
            <input
              v-model="responsable"
              type="checkbox"
            >
            Es el responsable del bien ante la administración
          </label>
          <p
            v-if="errorForm || registrar.error.value"
            class="error"
            role="alert"
          >
            {{ errorForm ?? registrar.error.value }}
          </p>
        </form>
      </div>
      <template #acciones>
        <HudBoton
          variante="fantasma"
          @click="registrando = false"
        >
          Cancelar
        </HudBoton>
        <HudBoton
          tipo="submit"
          form="formulario-residente"
          :cargando="registrar.cargando.value"
        >
          Registrar
        </HudBoton>
      </template>
    </HudDialogo>

    <HudDialogo
      v-model:abierto="terminando"
      titulo="Terminar la residencia"
    >
      <p>
        {{ elegida?.persona.nombre }} dejará de figurar como residente desde hoy y perderá el rol de residente. Si no le queda
        otro vínculo en la copropiedad, se revocan sus credenciales de acceso.
      </p>
      <p
        v-if="terminar.error.value"
        class="error"
        role="alert"
      >
        {{ terminar.error.value }}
      </p>
      <template #acciones>
        <HudBoton
          variante="fantasma"
          @click="terminando = false"
        >
          Cancelar
        </HudBoton>
        <HudBoton
          :cargando="terminar.cargando.value"
          @click="confirmarTerminar"
        >
          Terminar
        </HudBoton>
      </template>
    </HudDialogo>
  </div>
</template>

<style scoped src="./panel-censo.css"></style>
