<script setup lang="ts">
/**
 * Búsqueda en el padrón por código del bien o documento. «Registrar» inscribe **en un toque** al
 * representante con todos sus bienes libres; «Con poder» registra a otra persona como apoderada
 * de ese bien (con el soporte si la asamblea lo exige). Si alguien adelantó el registro de ese
 * inmueble con su código, el resultado lo muestra y la mesa lo aprueba desde aquí («Aprobar en la
 * sala» cuenta para el quórum en ese momento) o corrige sus datos («Corregir datos»: nombre, documento y
 * contacto mal escritos); la aprobación y la corrección las hace `RegistrosPorValidar`.
 *
 * Se maneja solo con el teclado (`composables/navegacionFilas`): desde el campo, Flecha abajo o Intro
 * pasan al primer resultado; Arriba/Abajo cambian de inmueble, Izquierda/Derecha de acción y Escape
 * regresa al campo. Tab sigue el orden natural.
 *
 * «Rótulo» (en la card y en «Con poder») abre un campo para el lector de código de barras: la pistola
 * escribe el código y termina en Enter, y con ese Enter se registra la asistencia **y** se liga el
 * rótulo en una sola petición. Si el rótulo ya lo tiene otro asistente, el back rechaza todo (no queda
 * registrado a medias) y el campo sigue abierto para leer otro.
 */
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import type { CoincidenciaMesa, Modalidad, RegistroAsistente } from '@/api/tipos'
import { useAccion } from '@/composables/useAccion'
import { useAdjuntos } from '@/composables/useAdjuntos'
import { teclaEnCampo, teclaEnLista } from '@/composables/navegacionFilas'
import { coeficiente } from '@/formato/decimales'
import HudAdjuntos from '@/hud/componentes/HudAdjuntos.vue'
import HudBoton from '@/hud/componentes/HudBoton.vue'
import HudCampo from '@/hud/componentes/HudCampo.vue'
import HudDialogo from '@/hud/componentes/HudDialogo.vue'
import HudInsignia from '@/hud/componentes/HudInsignia.vue'
import { buscarEnMesa, registrarAsistente } from '../api'
import { bienesDelRepresentante } from '../reglas'

const props = defineProps<{ entidadId: string; reunionId: string; modalidad: Modalidad; exigeSoporte: boolean; autorizarTardio?: boolean }>()
const emit = defineEmits<{ registrado: [r: RegistroAsistente]; agregarInmueble: [asistenteId: string]; aprobarPendiente: [autorregistroId: string, enSala: boolean]; corregirPendiente: [autorregistroId: string] }>()

const texto = ref('')
const coincidencias = ref<CoincidenciaMesa[]>([])
const buscando = ref(false)
const errorBusqueda = ref<string | null>(null)
let temporizador: ReturnType<typeof setTimeout> | undefined
let turno = 0

// Registro del representante (un toque)
const registrar = useAccion((clave, c: CoincidenciaMesa, rotulo?: string) =>
  registrarAsistente(
    props.entidadId,
    props.reunionId,
    { persona_id: c.representante_persona_id, bienes_propios: bienesDelRepresentante(c, coincidencias.value), telefono: c.representante_telefono, rotulo: rotulo ?? null, metodo: 'mesa', autorizar_tardio: props.autorizarTardio ?? false },
    clave,
  ),
)

// Rótulo del representante: el bien de la card que tiene el campo abierto y el código que se lee.
const rotuloAbierto = ref<string | null>(null)
const codigoRotulo = ref('')

// Registro con poder
const conPoder = ref<CoincidenciaMesa | null>(null)
const abiertoPoder = ref(false)
const nombre = ref('')
const documento = ref('')
const telefono = ref('')
const soporteAparte = ref(false)
const rotuloPoderAbierto = ref(false)
const codigoRotuloPoder = ref('')
const soporte = useAdjuntos(() => props.entidadId, 'personal')
const errorPoder = ref<string | null>(null)
const registrarPoder = useAccion((clave) =>
  registrarAsistente(
    props.entidadId,
    props.reunionId,
    {
      nombre: nombre.value.trim(),
      documento: documento.value.trim(),
      telefono: telefono.value.trim() || null,
      rotulo: codigoRotuloPoder.value.trim() || null,
      poderes: [{ bien_privado_id: conPoder.value?.bien_privado_id ?? '', soporte_archivo_id: soporte.ids()[0] ?? null, soporte_aparte: soporteAparte.value && !soporte.ids().length }],
      metodo: 'mesa',
      autorizar_tardio: props.autorizarTardio ?? false,
    },
    clave,
  ),
)

function buscar(t: string, espera = 300) {
  clearTimeout(temporizador)
  const n = ++turno
  if (t.trim().length < 2) {
    coincidencias.value = []
    return
  }
  buscando.value = true
  temporizador = setTimeout(async () => {
    try {
      const r = await buscarEnMesa(props.entidadId, props.reunionId, t)
      if (n === turno) {
        coincidencias.value = r
        errorBusqueda.value = null
      }
    } catch {
      if (n === turno) errorBusqueda.value = 'No se pudo buscar en el padrón. Intente de nuevo.'
    } finally {
      if (n === turno) buscando.value = false
    }
  }, espera)
}

watch(texto, (t) => {
  rotuloAbierto.value = null
  buscar(t)
})

/** Repite la búsqueda actual (p. ej. tras aprobar un registro pendiente desde un resultado). */
function repetir() {
  buscar(texto.value, 0)
}

const raiz = useTemplateRef<HTMLDivElement>('raiz')
/** Deja el cursor en el campo de búsqueda para registrar a la siguiente persona sin tocar la pantalla. */
function enfocar() {
  campoBusqueda()?.focus()
}
const campoBusqueda = () => raiz.value?.querySelector<HTMLInputElement>('input[type="search"]') ?? null
const listaResultados = useTemplateRef<HTMLUListElement>('resultados')
defineExpose({ repetir, enfocar })

const enSalaSePuede = computed(() => props.modalidad === 'presencial' || props.modalidad === 'mixta')

async function registrarRepresentante(c: CoincidenciaMesa) {
  const r = await registrar.ejecutar(c)
  if (!r.ok) return
  texto.value = ''
  emit('registrado', r.valor)
}

/** Abre (o cierra) el campo del lector en la card de ese bien y deja el cursor en él. */
async function alternarRotulo(c: CoincidenciaMesa) {
  registrar.reiniciar()
  codigoRotulo.value = ''
  rotuloAbierto.value = rotuloAbierto.value === c.bien_privado_id ? null : c.bien_privado_id
  if (!rotuloAbierto.value) return
  await nextTick()
  raiz.value?.querySelector<HTMLInputElement>('.campo-rotulo input')?.focus()
}

function cerrarRotulo() {
  rotuloAbierto.value = null
  enfocar()
}

/** Enter del lector: registra al representante con el rótulo leído. */
async function registrarConRotulo(c: CoincidenciaMesa) {
  const codigo = codigoRotulo.value.trim()
  if (!codigo) return
  // El back guarda también las respuestas de error de una clave: cada lectura lleva la suya.
  if (registrar.error.value) registrar.reiniciar()
  const r = await registrar.ejecutar(c, codigo)
  if (!r.ok) {
    codigoRotulo.value = '' // el campo sigue abierto: la próxima lectura no se pega a la anterior
    return
  }
  rotuloAbierto.value = null
  texto.value = ''
  emit('registrado', r.valor)
}

function abrirPoder(c: CoincidenciaMesa) {
  conPoder.value = c
  nombre.value = documento.value = telefono.value = codigoRotuloPoder.value = ''
  rotuloPoderAbierto.value = false
  soporteAparte.value = false
  soporte.limpiar()
  errorPoder.value = null
  registrarPoder.reiniciar()
  abiertoPoder.value = true
}

async function confirmarPoder() {
  errorPoder.value =
    !nombre.value.trim() || !documento.value.trim() ? 'Escriba el nombre y el documento del apoderado.'
      : props.exigeSoporte && !soporte.ids().length && !soporteAparte.value ? 'Esta asamblea exige el soporte del poder: adjúntelo o marque que se entregó aparte.'
        : null
  if (errorPoder.value) return
  if (registrarPoder.error.value) registrarPoder.reiniciar() // la clave de un intento fallido no sirve con otros datos
  const r = await registrarPoder.ejecutar()
  if (!r.ok) {
    if (rotuloPoderAbierto.value) await seleccionarRotuloPoder()
    return
  }
  abiertoPoder.value = false
  texto.value = ''
  emit('registrado', r.valor)
}

/** Abre el campo del rótulo del apoderado y deja el cursor en él. */
async function abrirRotuloPoder() {
  rotuloPoderAbierto.value = true
  await seleccionarRotuloPoder()
}

/** Cursor en el campo del rótulo con su texto seleccionado: la próxima lectura lo reemplaza. */
async function seleccionarRotuloPoder() {
  await nextTick()
  const campo = document.querySelector<HTMLInputElement>('#formulario-poder .campo-rotulo-poder input')
  campo?.focus()
  campo?.select()
}

onBeforeUnmount(() => clearTimeout(temporizador))
</script>

<template>
  <div
    ref="raiz"
    class="campos"
  >
    <HudCampo
      v-model="texto"
      etiqueta="Buscar en el padrón"
      tipo="search"
      autocompletar="off"
      ayuda="Código del bien (T1-101) o documento del propietario."
      @keydown="(e: KeyboardEvent) => teclaEnCampo(e, listaResultados)"
    />
    <p
      v-if="errorBusqueda"
      class="error"
      role="alert"
    >
      {{ errorBusqueda }}
    </p>
    <p
      v-else-if="texto.trim().length >= 2 && !buscando && coincidencias.length === 0"
      class="texto-2"
    >
      Nada coincide en el padrón.
    </p>
    <ul
      v-if="coincidencias.length"
      ref="resultados"
      class="lista"
      aria-label="Coincidencias en el padrón"
      @keydown="(e: KeyboardEvent) => listaResultados && teclaEnLista(e, listaResultados, campoBusqueda())"
    >
      <li
        v-for="c in coincidencias"
        :key="c.bien_privado_id"
      >
        <span class="crece">
          <strong>{{ c.codigo }} · {{ c.representante_nombre ?? 'Sin representante' }}</strong>
          <small>
            Coeficiente {{ coeficiente(c.coeficiente) }}{{ c.otros_bienes.length ? ` · ${c.otros_bienes.length} bien(es) más` : '' }}
          </small>
        </span>
        <HudInsignia
          v-if="c.moroso"
          tono="aviso"
        >
          En mora
        </HudInsignia>
        <template v-if="c.asistente_actual">
          <HudInsignia tono="info">
            Ya registrado
          </HudInsignia>
          <HudBoton
            variante="secundario"
            @click="emit('agregarInmueble', c.asistente_actual)"
          >
            Agregar inmueble<span class="solo-lector"> al asistente de {{ c.codigo }}</span>
          </HudBoton>
        </template>
        <div
          v-else-if="c.autorregistro_pendiente_id"
          class="botones"
        >
          <HudInsignia tono="aviso">
            Registro adelantado: {{ c.autorregistro_pendiente_nombre }}
          </HudInsignia>
          <HudBoton
            v-if="enSalaSePuede"
            @click="emit('aprobarPendiente', c.autorregistro_pendiente_id, true)"
          >
            Aprobar en la sala<span class="solo-lector"> el registro de {{ c.codigo }}</span>
          </HudBoton>
          <HudBoton
            v-if="modalidad !== 'presencial'"
            variante="secundario"
            @click="emit('aprobarPendiente', c.autorregistro_pendiente_id, false)"
          >
            Aprobar<span class="solo-lector"> el registro de {{ c.codigo }} (se conecta)</span>
          </HudBoton>
          <HudBoton
            variante="fantasma"
            @click="emit('corregirPendiente', c.autorregistro_pendiente_id)"
          >
            Corregir datos<span class="solo-lector"> del registro de {{ c.codigo }}</span>
          </HudBoton>
        </div>
        <div
          v-else
          class="botones"
        >
          <HudBoton
            v-if="c.representante_persona_id"
            :cargando="registrar.cargando.value"
            @click="registrarRepresentante(c)"
          >
            Registrar<span class="solo-lector"> a {{ c.representante_nombre }} con {{ c.codigo }}</span>
          </HudBoton>
          <HudBoton
            v-if="c.representante_persona_id"
            variante="secundario"
            :aria-expanded="rotuloAbierto === c.bien_privado_id"
            @click="alternarRotulo(c)"
          >
            Rótulo<span class="solo-lector"> de {{ c.representante_nombre }} con {{ c.codigo }}</span>
          </HudBoton>
          <HudBoton
            variante="secundario"
            @click="abrirPoder(c)"
          >
            Con poder<span class="solo-lector"> para {{ c.codigo }}</span>
          </HudBoton>
        </div>
        <form
          v-if="rotuloAbierto === c.bien_privado_id"
          class="campo-rotulo"
          novalidate
          @submit.prevent="registrarConRotulo(c)"
        >
          <HudCampo
            v-model="codigoRotulo"
            etiqueta="Rótulo"
            autocompletar="off"
            :maximo="32"
            ayuda="Pase el rótulo por el lector: al terminar (Enter) se registra a la persona con ese rótulo. Escape cancela."
            @keydown.esc.stop="cerrarRotulo"
          />
        </form>
      </li>
    </ul>
    <p
      v-if="registrar.error.value"
      class="error"
      role="alert"
    >
      {{ registrar.error.value }}
    </p>

    <HudDialogo
      v-model:abierto="abiertoPoder"
      :titulo="conPoder ? `Apoderado de ${conPoder.codigo}` : ''"
    >
      <form
        id="formulario-poder"
        class="campos"
        novalidate
        @submit.prevent="confirmarPoder"
      >
        <HudCampo
          v-model="nombre"
          etiqueta="Nombre del apoderado"
          autocompletar="off"
        />
        <HudCampo
          v-model="documento"
          etiqueta="Documento del apoderado"
          autocompletar="off"
        />
        <HudCampo
          v-model="telefono"
          etiqueta="Celular (opcional, para votar por WhatsApp)"
          tipo="tel"
          autocompletar="off"
        />
        <div class="campos">
          <HudBoton
            v-if="!rotuloPoderAbierto"
            variante="secundario"
            @click="abrirRotuloPoder"
          >
            Rótulo<span class="solo-lector"> del apoderado</span>
          </HudBoton>
          <HudCampo
            v-else
            v-model="codigoRotuloPoder"
            class="campo-rotulo-poder"
            etiqueta="Rótulo del apoderado"
            autocompletar="off"
            :maximo="32"
            ayuda="Pase el rótulo por el lector: al terminar (Enter) se registra al apoderado con ese rótulo."
            @keydown.enter.prevent="confirmarPoder"
          />
        </div>
        <div>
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
        </div>
        <p
          v-if="errorPoder || registrarPoder.error.value || soporte.error.value"
          class="error"
          role="alert"
        >
          {{ errorPoder ?? registrarPoder.error.value ?? soporte.error.value }}
        </p>
      </form>
      <template #acciones>
        <HudBoton
          variante="fantasma"
          @click="abiertoPoder = false"
        >
          Cancelar
        </HudBoton>
        <HudBoton
          tipo="submit"
          form="formulario-poder"
          :cargando="registrarPoder.cargando.value"
          :deshabilitado="soporte.subiendo.value"
        >
          Registrar apoderado
        </HudBoton>
      </template>
    </HudDialogo>
  </div>
</template>

<style scoped src="../vistas/asambleas.css"></style>
<style scoped>
.campo-rotulo {
  flex: 1 1 100%;
}
</style>
