<script setup lang="ts">
/**
 * Suma bienes a un asistente ya registrado (una persona puede representar varios): se busca el
 * bien en el padrón y, si es de la misma persona, se agrega como propio; si es de otro
 * propietario, se agrega con poder (con el soporte si la asamblea lo exige, o marcando que se
 * entregó aparte —en físico o por WhatsApp— para no frenar la fila). El asistente sigue siendo
 * uno solo y vota una vez por todos sus bienes. Solo con el registro abierto: quien lo usa no lo
 * ofrece cuando está cerrado (el back responde 409). Con `codigo`, abre con ese inmueble ya buscado
 * (la mesa llega aquí cuando el celular que digitó ya es de este asistente).
 */
import { ref, watch } from 'vue'
import type { Asistente, CoincidenciaMesa } from '@/api/tipos'
import { useAccion } from '@/composables/useAccion'
import { useAdjuntos } from '@/composables/useAdjuntos'
import { coeficiente } from '@/formato/decimales'
import HudAdjuntos from '@/hud/componentes/HudAdjuntos.vue'
import HudAccion from '@/hud/componentes/HudAccion.vue'
import HudBoton from '@/hud/componentes/HudBoton.vue'
import HudCampo from '@/hud/componentes/HudCampo.vue'
import HudDialogo from '@/hud/componentes/HudDialogo.vue'
import HudInsignia from '@/hud/componentes/HudInsignia.vue'
import { agregarPoder, buscarEnMesa, registrarAsistente } from '../api'

const props = defineProps<{ entidadId: string; reunionId: string; asistente: Asistente | null; exigeSoporte: boolean; codigo?: string }>()
const abierto = defineModel<boolean>('abierto', { required: true })
const emit = defineEmits<{ agregado: [texto: string] }>()

const texto = ref('')
const coincidencias = ref<CoincidenciaMesa[]>([])
const errorBusqueda = ref<string | null>(null)
const conPoder = ref<CoincidenciaMesa | null>(null)
const soporte = useAdjuntos(() => props.entidadId, 'personal')
const errorSoporte = ref<string | null>(null)
const soporteAparte = ref(false)
let temporizador: ReturnType<typeof setTimeout> | undefined
let turno = 0

const esPropio = (c: CoincidenciaMesa) => !!props.asistente && c.representante_persona_id === props.asistente.persona_id

const agregarPropio = useAccion((clave, c: CoincidenciaMesa) =>
  registrarAsistente(
    props.entidadId,
    props.reunionId,
    { persona_id: props.asistente?.persona_id, bienes_propios: [c.bien_privado_id], metodo: props.asistente?.metodo ?? 'mesa', enviar_confirmacion: false },
    clave,
  ),
)
const agregarConPoder = useAccion(() =>
  agregarPoder(props.entidadId, props.reunionId, props.asistente?.id ?? '', conPoder.value?.bien_privado_id ?? '', soporte.ids()[0] ?? null, soporteAparte.value),
)

watch(abierto, (si) => {
  texto.value = si ? (props.codigo ?? '') : ''
  if (!si) return
  coincidencias.value = []
  errorBusqueda.value = null
  conPoder.value = null
  errorSoporte.value = null
  soporteAparte.value = false
  soporte.limpiar()
  agregarPropio.reiniciar()
  agregarConPoder.reiniciar()
})

watch(texto, (t) => {
  clearTimeout(temporizador)
  const n = ++turno
  if (t.trim().length < 2) {
    coincidencias.value = []
    return
  }
  temporizador = setTimeout(async () => {
    try {
      const r = await buscarEnMesa(props.entidadId, props.reunionId, t)
      if (n === turno) {
        coincidencias.value = r
        errorBusqueda.value = null
      }
    } catch {
      if (n === turno) errorBusqueda.value = 'No se pudo buscar en el padrón. Intente de nuevo.'
    }
  }, 300)
})

function terminar(c: CoincidenciaMesa) {
  abierto.value = false
  emit('agregado', `${c.codigo} agregado a ${props.asistente?.nombre ?? 'el asistente'}.`)
}

async function sumarPropio(c: CoincidenciaMesa) {
  if ((await agregarPropio.ejecutar(c)).ok) terminar(c)
}

function pedirPoder(c: CoincidenciaMesa) {
  conPoder.value = c
  errorSoporte.value = null
  soporteAparte.value = false
  soporte.limpiar()
  agregarConPoder.reiniciar()
}

async function confirmarPoder() {
  const c = conPoder.value
  if (!c) return
  if (props.exigeSoporte && !soporte.ids().length && !soporteAparte.value) {
    errorSoporte.value = 'Esta asamblea exige el soporte del poder: adjúntelo o marque que se entregó aparte.'
    return
  }
  errorSoporte.value = null
  if ((await agregarConPoder.ejecutar()).ok) terminar(c)
}
</script>

<template>
  <HudDialogo
    v-model:abierto="abierto"
    :titulo="asistente ? `Agregar inmueble a ${asistente.nombre}` : ''"
  >
    <div class="campos">
      <p class="texto-2">
        El asistente sigue siendo uno solo y vota una vez por todos sus inmuebles. Busque el inmueble por su código o por el documento del propietario.
      </p>
      <HudCampo
        v-model="texto"
        etiqueta="Buscar inmueble"
        tipo="search"
        autocompletar="off"
        ayuda="Código del bien (T1-101) o documento del propietario."
      />
      <p
        v-if="errorBusqueda"
        class="error"
        role="alert"
      >
        {{ errorBusqueda }}
      </p>
      <p
        v-else-if="texto.trim().length >= 2 && coincidencias.length === 0"
        class="texto-2"
      >
        Nada coincide en el padrón.
      </p>
      <ul
        v-if="coincidencias.length && !conPoder"
        class="lista"
        aria-label="Inmuebles encontrados"
      >
        <li
          v-for="c in coincidencias"
          :key="c.bien_privado_id"
        >
          <span class="crece">
            <strong>{{ c.codigo }} · {{ c.representante_nombre ?? 'Sin representante' }}</strong>
            <small>Coeficiente {{ coeficiente(c.coeficiente) }}</small>
          </span>
          <HudInsignia
            v-if="c.moroso"
            tono="aviso"
          >
            En mora
          </HudInsignia>
          <HudInsignia
            v-if="c.asistente_actual"
            tono="info"
          >
            {{ c.asistente_actual === asistente?.id ? 'Ya lo tiene' : 'Ya registrado' }}
          </HudInsignia>
          <HudAccion
            v-else-if="esPropio(c)"
            icono="agregar"
            principal
            :cargando="agregarPropio.cargando.value"
            @click="sumarPropio(c)"
          >
            Agregar<span class="solo-lector"> {{ c.codigo }}</span>
          </HudAccion>
          <HudAccion
            v-else
            icono="poder"
            @click="pedirPoder(c)"
          >
            Con poder<span class="solo-lector"> para {{ c.codigo }}</span>
          </HudAccion>
        </li>
      </ul>
      <div
        v-if="conPoder"
        class="campos"
      >
        <p>
          <strong>{{ conPoder.codigo }}</strong> es de {{ conPoder.representante_nombre ?? 'otro propietario' }}: se agrega con poder.
        </p>
        <p class="texto-2">
          Soporte del poder{{ exigeSoporte ? ' (obligatorio)' : ' (opcional)' }}
        </p>
        <HudAdjuntos
          :adjuntos="soporte.adjuntos.value"
          acepta="image/*,application/pdf"
          :subiendo="soporte.subiendo.value"
          @subir="soporte.subir"
          @abrir="soporte.abrir"
          @quitar="soporte.quitar"
        />
        <label class="casilla">
          <input
            v-model="soporteAparte"
            type="checkbox"
          >
          El poder se entregó en físico o por WhatsApp (se verifica después)
        </label>
        <div class="botones">
          <HudBoton
            variante="fantasma"
            @click="conPoder = null"
          >
            Elegir otro
          </HudBoton>
          <HudBoton
            :cargando="agregarConPoder.cargando.value"
            :deshabilitado="soporte.subiendo.value"
            @click="confirmarPoder"
          >
            Agregar con poder
          </HudBoton>
        </div>
      </div>
      <p
        v-if="errorSoporte || agregarPropio.error.value || agregarConPoder.error.value || soporte.error.value"
        class="error"
        role="alert"
      >
        {{ errorSoporte ?? agregarPropio.error.value ?? agregarConPoder.error.value ?? soporte.error.value }}
      </p>
    </div>
    <template #acciones>
      <HudBoton
        variante="fantasma"
        @click="abierto = false"
      >
        Cerrar
      </HudBoton>
    </template>
  </HudDialogo>
</template>

<style scoped src="../vistas/asambleas.css"></style>
