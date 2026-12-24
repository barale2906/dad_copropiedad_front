<script setup lang="ts">
/** Asistentes registrados: bienes, coeficiente, presencia, rótulo y WhatsApp; salida, reingreso, rótulo Code 128 y reenvío de la confirmación. */
import { computed, ref } from 'vue'
import type { Asistente, AutorizacionRegistro, MotivoSalida } from '@/api/tipos'
import { opcionesDe } from '@/composables/textos-acceso'
import { useAccion } from '@/composables/useAccion'
import { coeficiente } from '@/formato/decimales'
import HudAccion from '@/hud/componentes/HudAccion.vue'
import HudBoton from '@/hud/componentes/HudBoton.vue'
import HudCampo from '@/hud/componentes/HudCampo.vue'
import HudDialogo from '@/hud/componentes/HudDialogo.vue'
import HudInsignia from '@/hud/componentes/HudInsignia.vue'
import HudSelector from '@/hud/componentes/HudSelector.vue'
import LectorQr from '@/hud/componentes/LectorQr.vue'
import IRotulo from '~icons/tabler/barcode'
import IWhatsapp from '~icons/tabler/brand-whatsapp'
import ICoeficiente from '~icons/tabler/chart-pie'
import IBienes from '~icons/tabler/home'
import { asignarRotulo, reenviarConfirmacion, reingreso, salida } from '../api'
import AgregarBienAsistente from './AgregarBienAsistente.vue'
import { coeficienteDe, estadoWhatsapp, MOTIVO_SALIDA, problemaCelular, resumenBienes } from '../reglas'

const props = defineProps<{ entidadId: string; reunionId: string; asistentes: Asistente[]; exigeSoporte?: boolean; registroCerrado?: boolean; autorizacionTardio?: AutorizacionRegistro | null }>()
const emit = defineEmits<{ cambio: [texto: string] }>()

const filtro = ref('')
const visibles = computed(() => {
  const t = filtro.value.trim().toLowerCase()
  return t ? props.asistentes.filter((a) => a.nombre.toLowerCase().includes(t) || a.bienes.some((b) => b.codigo.toLowerCase().includes(t))) : props.asistentes
})
const presentes = computed(() => props.asistentes.filter((a) => a.presente).length)

// Salida
const saliendo = ref<Asistente | null>(null)
const abiertoSalida = computed({ get: () => !!saliendo.value, set: (si: boolean) => !si && (saliendo.value = null) })
const motivo = ref<MotivoSalida>('se_retiro')
const detalle = ref('')
const registrarSalida = useAccion(() => salida(props.entidadId, props.reunionId, saliendo.value?.id ?? '', motivo.value, detalle.value))
const volver = useAccion((_c, a: Asistente) => reingreso(props.entidadId, props.reunionId, a.id, props.autorizacionTardio ?? null))

// Agregar inmuebles al mismo asistente: solo con el registro abierto (cerrado sería seguir recibiendo registros)
const agregando = ref<Asistente | null>(null)
const codigoAgregar = ref('')
const abiertoAgregar = computed({ get: () => !!agregando.value && !props.registroCerrado, set: (si: boolean) => !si && (agregando.value = null) })

/**
 * Abre «Agregar inmueble» para un asistente (lo usa el buscador cuando el bien ya está registrado, o
 * cuando el celular digitado ya es de ese asistente: entonces con el inmueble `codigo` ya buscado).
 */
function abrirAgregar(asistenteId: string, codigo = '') {
  codigoAgregar.value = codigo
  agregando.value = props.asistentes.find((a) => a.id === asistenteId) ?? null
}
defineExpose({ abrirAgregar })

// Rótulo
const rotulando = ref<Asistente | null>(null)
const abiertoRotulo = computed({ get: () => !!rotulando.value, set: (si: boolean) => !si && (rotulando.value = null) })
const rotulo = useAccion((_c, codigo: string | null) => asignarRotulo(props.entidadId, props.reunionId, rotulando.value?.id ?? '', codigo))

// Confirmación por WhatsApp: sin ella, las preguntas no le llegan al celular.
const avisando = ref<Asistente | null>(null)
const abiertoWhatsapp = computed({ get: () => !!avisando.value, set: (si: boolean) => !si && (avisando.value = null) })
const celular = ref('')
const errorCelular = ref<string | null>(null)
const reenviar = useAccion((_c, a: Asistente, telefono: string) => reenviarConfirmacion(props.entidadId, props.reunionId, a.id, telefono))

function abrirWhatsapp(a: Asistente) {
  reenviar.reiniciar()
  errorCelular.value = null
  celular.value = a.telefono ?? ''
  avisando.value = a
}

async function enviarConfirmacion() {
  const a = avisando.value
  if (!a) return
  const numero = celular.value.trim()
  errorCelular.value = numero ? problemaCelular(numero, a.telefono) : 'Escriba el celular.'
  if (errorCelular.value || !(await reenviar.ejecutar(a, numero)).ok) return
  avisando.value = null
  emit('cambio', `Confirmación de WhatsApp en camino a ${a.nombre}: debe tocar «Confirmar» para votar por ahí.`)
}

async function confirmarSalida() {
  const nombre = saliendo.value?.nombre
  if (!(await registrarSalida.ejecutar()).ok) return
  saliendo.value = null
  emit('cambio', `Salida de ${nombre} registrada.`)
}

async function reingresar(a: Asistente) {
  if ((await volver.ejecutar(a)).ok) emit('cambio', `${a.nombre} volvió a la sala.`)
}

function abrirRotulo(a: Asistente) {
  rotulo.reiniciar()
  rotulando.value = a
}

async function guardarRotulo(codigo: string | null) {
  const nombre = rotulando.value?.nombre
  if (!(await rotulo.ejecutar(codigo)).ok) return
  rotulando.value = null
  emit('cambio', codigo ? `Rótulo ${codigo} entregado a ${nombre}.` : `Se retiró el rótulo de ${nombre}.`)
}

function abrirSalida(a: Asistente) {
  motivo.value = 'se_retiro'
  detalle.value = ''
  registrarSalida.reiniciar()
  saliendo.value = a
}
</script>

<template>
  <div class="campos">
    <div class="filtros">
      <HudCampo
        v-model="filtro"
        etiqueta="Filtrar asistentes"
        tipo="search"
        autocompletar="off"
      />
      <p class="texto-2">
        {{ presentes }} presente(s) de {{ asistentes.length }} registrado(s).
      </p>
    </div>
    <p
      v-if="volver.error.value"
      class="error"
      role="alert"
    >
      {{ volver.error.value }}
    </p>
    <p
      v-if="asistentes.length === 0"
      class="texto-2"
    >
      Aún no hay asistentes.
    </p>
    <p
      v-else-if="visibles.length === 0"
      class="texto-2"
    >
      Ningún asistente coincide con el filtro.
    </p>
    <ul
      v-else
      class="lista"
      aria-label="Asistentes"
    >
      <li
        v-for="a in visibles"
        :key="a.id"
      >
        <HudInsignia :tono="a.presente ? 'exito' : 'neutro'">
          {{ a.presente ? 'En la sala' : 'Salió' }}
        </HudInsignia>
        <span class="crece">
          <strong>{{ a.nombre }}</strong>
          <small class="ficha">
            <span><IBienes aria-hidden="true" />{{ resumenBienes(a) }}</span>
            <span><ICoeficiente aria-hidden="true" />{{ coeficiente(coeficienteDe(a)) }}</span>
            <span v-if="a.rotulo"><IRotulo aria-hidden="true" />rótulo {{ a.rotulo }}</span>
            <span :class="{ confirmado: a.whatsapp_confirmado, fallido: !a.whatsapp_confirmado && a.entrega_confirmacion === 'failed' }">
              <IWhatsapp aria-hidden="true" />{{ estadoWhatsapp(a) }}
            </span>
          </small>
          <small
            v-if="a.tardio_en"
            class="tardio"
          >
            <HudInsignia tono="aviso">Tardío</HudInsignia>
            ingresó con el registro cerrado{{ a.tardio_aprobado_por ? ` · autorizó: ${a.tardio_aprobado_por}` : '' }}{{ a.tardio_comentario ? ` · ${a.tardio_comentario}` : '' }}
          </small>
        </span>
        <div
          class="acciones"
          :class="{ sinAgregar: registroCerrado }"
          role="group"
          :aria-label="`Acciones de ${a.nombre}`"
        >
          <HudAccion
            v-if="!registroCerrado"
            icono="agregar-inmueble"
            @click="abrirAgregar(a.id)"
          >
            Agregar inmueble<span class="solo-lector"> a {{ a.nombre }}</span>
          </HudAccion>
          <HudAccion
            icono="rotulo"
            @click="abrirRotulo(a)"
          >
            Rótulo<span class="solo-lector"> de {{ a.nombre }}</span>
          </HudAccion>
          <HudAccion
            v-if="!a.whatsapp_confirmado"
            icono="whatsapp"
            @click="abrirWhatsapp(a)"
          >
            {{ a.telefono ? 'Reenviar WhatsApp' : 'Enviar WhatsApp' }}<span class="solo-lector"> a {{ a.nombre }}</span>
          </HudAccion>
          <HudAccion
            v-if="a.presente"
            icono="salida"
            class="presencia"
            @click="abrirSalida(a)"
          >
            Salida<span class="solo-lector"> de {{ a.nombre }}</span>
          </HudAccion>
          <HudAccion
            v-else
            icono="ingreso"
            class="presencia"
            principal
            :deshabilitado="volver.cargando.value"
            @click="reingresar(a)"
          >
            Reingreso<span class="solo-lector"> de {{ a.nombre }}</span>
          </HudAccion>
        </div>
      </li>
    </ul>

    <HudDialogo
      v-model:abierto="abiertoSalida"
      :titulo="saliendo ? `Salida de ${saliendo.nombre}` : ''"
    >
      <form
        id="formulario-salida"
        class="campos"
        @submit.prevent="confirmarSalida"
      >
        <HudSelector
          v-model="motivo"
          etiqueta="Motivo"
          :opciones="opcionesDe(MOTIVO_SALIDA)"
        />
        <HudCampo
          v-model="detalle"
          etiqueta="Detalle (opcional)"
          autocompletar="off"
        />
        <p class="texto-2">
          Sus bienes dejan de contar para el quórum hasta que vuelva.
        </p>
        <p
          v-if="registrarSalida.error.value"
          class="error"
          role="alert"
        >
          {{ registrarSalida.error.value }}
        </p>
      </form>
      <template #acciones>
        <HudBoton
          variante="fantasma"
          @click="saliendo = null"
        >
          Volver
        </HudBoton>
        <HudBoton
          tipo="submit"
          form="formulario-salida"
          :cargando="registrarSalida.cargando.value"
        >
          Registrar salida
        </HudBoton>
      </template>
    </HudDialogo>

    <HudDialogo
      v-model:abierto="abiertoRotulo"
      :titulo="rotulando ? `Rótulo de ${rotulando.nombre}` : ''"
    >
      <div class="campos">
        <p class="texto-2">
          Lea el rótulo Code 128 que se le entrega (con el lector o la cámara) o escriba su código.
        </p>
        <LectorQr
          etiqueta="Código del rótulo"
          :formatos="['code_128']"
          ayuda="Pase el rótulo por el lector o escriba el código (ASM-0001) y presione Enter."
          :cargando="rotulo.cargando.value"
          @leido="guardarRotulo"
        />
        <p
          v-if="rotulo.error.value"
          class="error"
          role="alert"
        >
          {{ rotulo.error.value }}
        </p>
      </div>
      <template #acciones>
        <HudBoton
          v-if="rotulando?.rotulo"
          variante="fantasma"
          :cargando="rotulo.cargando.value"
          @click="guardarRotulo(null)"
        >
          Quitar el rótulo {{ rotulando.rotulo }}
        </HudBoton>
        <HudBoton
          variante="secundario"
          @click="rotulando = null"
        >
          Cerrar
        </HudBoton>
      </template>
    </HudDialogo>

    <HudDialogo
      v-model:abierto="abiertoWhatsapp"
      :titulo="avisando ? `WhatsApp de ${avisando.nombre}` : ''"
    >
      <form
        id="formulario-whatsapp"
        class="campos"
        novalidate
        @submit.prevent="enviarConfirmacion"
      >
        <p class="texto-2">
          Le llega un mensaje con el botón «Confirmar». Al tocarlo recibe las votaciones abiertas y las que se abran después.
        </p>
        <HudCampo
          v-model="celular"
          etiqueta="Celular de WhatsApp"
          tipo="tel"
          autocompletar="off"
          :error="errorCelular"
          ayuda="Si el mensaje no le llegó, puede escribir otro número."
        />
        <p
          v-if="reenviar.error.value"
          class="error"
          role="alert"
        >
          {{ reenviar.error.value }}
        </p>
      </form>
      <template #acciones>
        <HudBoton
          variante="fantasma"
          @click="avisando = null"
        >
          Volver
        </HudBoton>
        <HudBoton
          tipo="submit"
          form="formulario-whatsapp"
          :cargando="reenviar.cargando.value"
        >
          Enviar confirmación
        </HudBoton>
      </template>
    </HudDialogo>

    <AgregarBienAsistente
      v-model:abierto="abiertoAgregar"
      :entidad-id="entidadId"
      :reunion-id="reunionId"
      :asistente="agregando"
      :exige-soporte="exigeSoporte ?? false"
      :codigo="codigoAgregar"
      @agregado="(t) => emit('cambio', t)"
    />
  </div>
</template>

<style scoped src="../vistas/asambleas.css"></style>
<style scoped>
/* El contador va al lado del filtro y baja si no cabe (en columnas fijas se montaba sobre el campo). */
.filtros {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
}

.filtros > :first-child {
  flex: 0 1 360px;
}

.ficha {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 14px;
}

.ficha > span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.ficha svg {
  flex: none;
  font-size: 15px;
}

.ficha .confirmado {
  color: var(--verde);
}

.ficha .fallido {
  color: var(--ambar);
}

/* Cuatro columnas fijas: cada acción queda alineada entre filas aunque falte la de WhatsApp. */
.acciones {
  display: grid;
  flex: 0 1 354px;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
  min-width: 0;
}

.acciones > * {
  width: auto;
}

.acciones .presencia {
  grid-column: 4;
}

/* Con el registro cerrado no está «Agregar inmueble»: quedan tres columnas del mismo ancho. */
.acciones.sinAgregar {
  flex-basis: 264px;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.acciones.sinAgregar .presencia {
  grid-column: 3;
}
</style>
