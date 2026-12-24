<script setup lang="ts">
/**
 * Búsqueda en el padrón por código del bien o documento. «Registrar» abre el campo del celular (con el del
 * censo ya escrito y seleccionado) y con Enter inscribe al representante con todos sus bienes libres y ese
 * número para votar por WhatsApp; vacío, se registra igual. «Con poder» registra a otra persona como apoderada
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
 *
 * Un celular es de un solo asistente por asamblea: si el digitado ya lo tiene otro, el back no registra
 * (`telefono_en_uso`) y aquí se ofrece agregarle este inmueble a ese asistente, con poder.
 */
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import type { Asistente, AutorizacionRegistro, CoincidenciaMesa, Modalidad, RegistroAsistente } from '@/api/tipos'
import { useAccion } from '@/composables/useAccion'
import { useAdjuntos } from '@/composables/useAdjuntos'
import { teclaEnCampo, teclaEnLista } from '@/composables/navegacionFilas'
import { mismoCelular } from '@/formato/celular'
import { coeficiente } from '@/formato/decimales'
import HudAdjuntos from '@/hud/componentes/HudAdjuntos.vue'
import HudAccion from '@/hud/componentes/HudAccion.vue'
import HudBoton from '@/hud/componentes/HudBoton.vue'
import HudCampo from '@/hud/componentes/HudCampo.vue'
import HudDialogo from '@/hud/componentes/HudDialogo.vue'
import HudInsignia from '@/hud/componentes/HudInsignia.vue'
import { asistentes, buscarEnMesa, registrarAsistente } from '../api'
import { bienesDelRepresentante, problemaCelular } from '../reglas'

const props = defineProps<{ entidadId: string; reunionId: string; modalidad: Modalidad; exigeSoporte: boolean; registroCerrado?: boolean; autorizacionTardio?: AutorizacionRegistro | null }>()
const emit = defineEmits<{ registrado: [r: RegistroAsistente]; agregarInmueble: [asistenteId: string, codigo?: string]; aprobarPendiente: [autorregistroId: string, enSala: boolean]; corregirPendiente: [autorregistroId: string] }>()

const texto = ref('')
const coincidencias = ref<CoincidenciaMesa[]>([])
const buscando = ref(false)
const errorBusqueda = ref<string | null>(null)
let temporizador: ReturnType<typeof setTimeout> | undefined
let turno = 0

// Registro del representante, con el celular que da en la mesa o con su rótulo
const registrar = useAccion((clave, c: CoincidenciaMesa, medio: { telefono?: string; rotulo?: string }) =>
  registrarAsistente(
    props.entidadId,
    props.reunionId,
    { persona_id: c.representante_persona_id, bienes_propios: bienesDelRepresentante(c, coincidencias.value), telefono: medio.telefono || c.representante_telefono, rotulo: medio.rotulo ?? null, metodo: 'mesa', autorizacion_tardio: props.autorizacionTardio ?? null },
    clave,
  ),
)

// Quién tiene ya el celular con que se intentó registrar `codigo`: se ofrece sumarle ese inmueble.
const duenoDelCelular = ref<{ asistente: Asistente; codigo: string } | null>(null)

async function buscarDuenoDelCelular(error: string | null, telefono: string | null | undefined, c: CoincidenciaMesa | null) {
  if (error !== 'telefono_en_uso' || !telefono || !c || props.registroCerrado) return
  // Si la consulta falla queda el mensaje del back, que ya dice quién tiene el celular.
  const lista = await asistentes(props.entidadId, props.reunionId).catch(() => [])
  const asistente = lista.find((a) => a.bienes.length > 0 && mismoCelular(a.telefono, telefono))
  if (asistente) duenoDelCelular.value = { asistente, codigo: c.codigo }
}

function agregarAlDueno() {
  if (!duenoDelCelular.value) return
  const { asistente, codigo } = duenoDelCelular.value
  duenoDelCelular.value = null
  abiertoPoder.value = false
  captura.value = null
  registrar.reiniciar()
  registrarPoder.reiniciar()
  emit('agregarInmueble', asistente.id, codigo)
}

// El campo abierto en la card de un bien (uno a la vez): el celular de «Registrar» o el lector de «Rótulo».
type Medio = 'celular' | 'rotulo'
const captura = ref<{ bien: string; medio: Medio } | null>(null)
const celular = ref('')
const errorCelular = ref<string | null>(null)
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
      autorizacion_tardio: props.autorizacionTardio ?? null,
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
  captura.value = null
  duenoDelCelular.value = null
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

const capturando = (c: CoincidenciaMesa, medio: Medio) => captura.value?.bien === c.bien_privado_id && captura.value.medio === medio

/** Abre (o cierra) el campo del celular o del rótulo en la card de ese bien y deja el cursor en él. */
async function alternarCaptura(c: CoincidenciaMesa, medio: Medio) {
  registrar.reiniciar()
  duenoDelCelular.value = null
  codigoRotulo.value = ''
  celular.value = c.representante_telefono ?? ''
  errorCelular.value = null
  captura.value = capturando(c, medio) ? null : { bien: c.bien_privado_id, medio }
  if (!captura.value) return
  await nextTick()
  const campo = raiz.value?.querySelector<HTMLInputElement>('.campo-captura input')
  campo?.focus()
  campo?.select() // lo que se digite reemplaza el celular del censo
}

function cerrarCaptura() {
  captura.value = null
  enfocar()
}

/** Enter en el celular: registra al representante con ese número. */
async function registrarConCelular(c: CoincidenciaMesa) {
  errorCelular.value = problemaCelular(celular.value, c.representante_telefono)
  if (errorCelular.value) return
  if (registrar.error.value) registrar.reiniciar()
  duenoDelCelular.value = null
  const r = await registrar.ejecutar(c, { telefono: celular.value.trim() })
  if (r.ok) terminar(r.valor)
  else await buscarDuenoDelCelular(registrar.codigo.value, celular.value.trim() || c.representante_telefono, c)
}

function terminar(r: RegistroAsistente) {
  captura.value = null
  texto.value = ''
  emit('registrado', r)
}

/** Enter del lector: registra al representante con el rótulo leído. */
async function registrarConRotulo(c: CoincidenciaMesa) {
  const codigo = codigoRotulo.value.trim()
  if (!codigo) return
  // El back guarda también las respuestas de error de una clave: cada lectura lleva la suya.
  if (registrar.error.value) registrar.reiniciar()
  duenoDelCelular.value = null
  const r = await registrar.ejecutar(c, { rotulo: codigo })
  if (!r.ok) {
    await buscarDuenoDelCelular(registrar.codigo.value, c.representante_telefono, c)
    codigoRotulo.value = '' // el campo sigue abierto: la próxima lectura no se pega a la anterior
    return
  }
  terminar(r.valor)
}

function abrirPoder(c: CoincidenciaMesa) {
  conPoder.value = c
  nombre.value = documento.value = telefono.value = codigoRotuloPoder.value = ''
  rotuloPoderAbierto.value = false
  soporteAparte.value = false
  soporte.limpiar()
  errorPoder.value = null
  duenoDelCelular.value = null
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
  duenoDelCelular.value = null
  const r = await registrarPoder.ejecutar()
  if (!r.ok) {
    await buscarDuenoDelCelular(registrarPoder.codigo.value, telefono.value.trim(), conPoder.value)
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
          <HudAccion
            v-if="!registroCerrado"
            icono="agregar-inmueble"
            @click="emit('agregarInmueble', c.asistente_actual)"
          >
            Agregar inmueble<span class="solo-lector"> al asistente de {{ c.codigo }}</span>
          </HudAccion>
        </template>
        <div
          v-else-if="c.autorregistro_pendiente_id"
          class="botones"
        >
          <HudInsignia tono="aviso">
            Registro adelantado: {{ c.autorregistro_pendiente_nombre }}
          </HudInsignia>
          <HudAccion
            v-if="enSalaSePuede"
            icono="aprobar"
            principal
            @click="emit('aprobarPendiente', c.autorregistro_pendiente_id, true)"
          >
            Aprobar en la sala<span class="solo-lector"> el registro de {{ c.codigo }}</span>
          </HudAccion>
          <HudAccion
            v-if="modalidad !== 'presencial'"
            icono="aprobar"
            @click="emit('aprobarPendiente', c.autorregistro_pendiente_id, false)"
          >
            Aprobar<span class="solo-lector"> el registro de {{ c.codigo }} (se conecta)</span>
          </HudAccion>
          <HudAccion
            icono="corregir"
            @click="emit('corregirPendiente', c.autorregistro_pendiente_id)"
          >
            Corregir datos<span class="solo-lector"> del registro de {{ c.codigo }}</span>
          </HudAccion>
        </div>
        <div
          v-else
          class="botones"
        >
          <HudAccion
            v-if="c.representante_persona_id"
            icono="registrar"
            principal
            :aria-expanded="capturando(c, 'celular')"
            @click="alternarCaptura(c, 'celular')"
          >
            Registrar<span class="solo-lector"> a {{ c.representante_nombre }} con {{ c.codigo }}</span>
          </HudAccion>
          <HudAccion
            v-if="c.representante_persona_id"
            icono="rotulo"
            :aria-expanded="capturando(c, 'rotulo')"
            @click="alternarCaptura(c, 'rotulo')"
          >
            Rótulo<span class="solo-lector"> de {{ c.representante_nombre }} con {{ c.codigo }}</span>
          </HudAccion>
          <HudAccion
            icono="poder"
            @click="abrirPoder(c)"
          >
            Con poder<span class="solo-lector"> para {{ c.codigo }}</span>
          </HudAccion>
        </div>
        <form
          v-if="capturando(c, 'celular')"
          class="campo-captura campo-celular"
          novalidate
          @submit.prevent="registrarConCelular(c)"
        >
          <HudCampo
            v-model="celular"
            etiqueta="Celular para votar por WhatsApp"
            tipo="tel"
            autocompletar="off"
            :maximo="20"
            :error="errorCelular"
            :ayuda="c.representante_telefono
              ? 'Confirme el del censo o escriba otro y pulse Enter para registrar. Vacío, se usa el del censo. Escape cancela.'
              : 'Escríbalo y pulse Enter para registrar. Vacío, se registra sin WhatsApp. Escape cancela.'"
            @keydown.esc.stop="cerrarCaptura"
          />
          <HudBoton
            tipo="submit"
            :cargando="registrar.cargando.value"
          >
            Guardar y registrar
          </HudBoton>
        </form>
        <form
          v-if="capturando(c, 'rotulo')"
          class="campo-captura campo-rotulo"
          novalidate
          @submit.prevent="registrarConRotulo(c)"
        >
          <HudCampo
            v-model="codigoRotulo"
            etiqueta="Rótulo"
            autocompletar="off"
            :maximo="32"
            ayuda="Pase el rótulo por el lector: al terminar (Enter) se registra a la persona con ese rótulo. Escape cancela."
            @keydown.esc.stop="cerrarCaptura"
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
    <HudBoton
      v-if="duenoDelCelular && !abiertoPoder"
      @click="agregarAlDueno"
    >
      Agregar {{ duenoDelCelular.codigo }} a {{ duenoDelCelular.asistente.nombre }}
    </HudBoton>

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
        <HudBoton
          v-if="duenoDelCelular"
          @click="agregarAlDueno"
        >
          Agregar {{ duenoDelCelular.codigo }} a {{ duenoDelCelular.asistente.nombre }}
        </HudBoton>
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
.campo-captura {
  flex: 1 1 100%;
}

/* El botón es para tabletas y celulares, cuyo teclado numérico puede no tener Enter. */
.campo-celular {
  display: grid;
  gap: 10px;
  justify-items: start;
}

.campo-celular > :first-child {
  width: 100%;
}
</style>
