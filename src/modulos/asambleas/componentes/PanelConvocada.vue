<script setup lang="ts">
/**
 * Después de convocar: el reenvío de la convocatoria (arriba), las constancias de envío con su
 * acuse (prueba de la convocatoria; una tarjeta por persona, en el orden de los bienes), la
 * impresión de rótulos y los bienes en mora (por códigos o planilla), que se pueden marcar hasta
 * que se instale.
 */
import { computed, onMounted, ref } from 'vue'
import { mensajeDeError } from '@/api/errores'
import type { Constancia, Modalidad, ResultadoMorosos } from '@/api/tipos'
import { useAccion } from '@/composables/useAccion'
import { fechaHora } from '@/formato/fechas'
import HudBoton from '@/hud/componentes/HudBoton.vue'
import HudCampo from '@/hud/componentes/HudCampo.vue'
import HudEstado from '@/hud/componentes/HudEstado.vue'
import HudInsignia from '@/hud/componentes/HudInsignia.vue'
import HudPanel from '@/hud/componentes/HudPanel.vue'
import { enlaceRegistroAsamblea } from '@/api/enlaces'
import HudDialogo from '@/hud/componentes/HudDialogo.vue'
import QrCompartir from '@/hud/componentes/QrCompartir.vue'
import { useEntidad } from '@/stores/entidad'
import IImprimir from '~icons/tabler/printer'
import { descargarHojaCodigos, constancias, marcarMorosos, regenerarCodigos, reenviarConvocatoria } from '../api'
import ImprimirRotulos from './ImprimirRotulos.vue'
import RegistrosPorValidar from './RegistrosPorValidar.vue'
import VideosProyeccion from './VideosProyeccion.vue'
import { constanciaEntregada, estadoConstancia } from '../reglas'

const props = defineProps<{ entidadId: string; reunionId: string; moraEditable: boolean; reenviable?: boolean; modalidad: Modalidad; exigeSoporte?: boolean; registroAbierto?: boolean }>()

const entidad = useEntidad()
const zona = computed(() => entidad.zonaHoraria)
const estado = ref<'cargando' | 'listo' | 'error'>('cargando')
const error = ref<string | null>(null)
const lista = ref<Constancia[]>([])
const codigos = ref('')
const resultado = ref<ResultadoMorosos | null>(null)
const imprimiendo = ref(false)
const entregadas = computed(() => lista.value.filter(constanciaEntregada).length)

const whatsapp = ref(true)
const correo = ref(true)
const reenviado = ref<string | null>(null)
const reenvio = useAccion(() => reenviarConvocatoria(props.entidadId, props.reunionId, { whatsapp: whatsapp.value, correo: correo.value }))

async function reenviar() {
  reenviado.value = null
  const r = await reenvio.ejecutar()
  if (!r.ok) return
  reenviado.value = `Reenviada: ${r.valor.envios_whatsapp} por WhatsApp, ${r.valor.envios_correo} por correo y ${r.valor.sin_contacto} sin contacto.`
  await cargar()
}

// Toda asamblea con registro: código de cada inmueble y página para adelantar el registro. La hoja de
// códigos en papel solo la necesitan las virtuales y mixtas (en una presencial el código va en el correo).
const conRegistro = computed(() => props.modalidad !== 'escrita')
const presencial = computed(() => props.modalidad === 'presencial')
const enlaceRegistro = computed(() => enlaceRegistroAsamblea(props.entidadId, props.reunionId))
const hojaCodigos = useAccion(() => descargarHojaCodigos(props.entidadId, props.reunionId))
const regenerando = ref(false)
const regenerado = ref<string | null>(null)
const validado = ref<string | null>(null)
const regenerar = useAccion(() => regenerarCodigos(props.entidadId, props.reunionId))

async function confirmarRegenerar() {
  const r = await regenerar.ejecutar()
  if (!r.ok) return
  regenerando.value = false
  regenerado.value = `Se generaron códigos nuevos para ${r.valor.bienes} bien(es). Reenvíe la convocatoria o vuelva a imprimir la hoja: los anteriores ya no sirven.`
}

const morosos = useAccion(() =>
  marcarMorosos(
    props.entidadId,
    props.reunionId,
    codigos.value.split(/[\s,;]+/).map((c) => c.trim().toUpperCase()).filter(Boolean),
  ),
)

async function guardarMorosos() {
  const r = await morosos.ejecutar()
  if (r.ok) resultado.value = r.valor
}

async function cargar() {
  try {
    lista.value = await constancias(props.entidadId, props.reunionId)
    estado.value = 'listo'
  } catch (e) {
    error.value = mensajeDeError(e)
    estado.value = 'error'
  }
}

onMounted(cargar)
</script>

<template>
  <HudPanel etiqueta="Constancias de la convocatoria">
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
      <form
        v-if="reenviable"
        class="reenvio"
        aria-label="Reenviar la convocatoria"
        @submit.prevent="reenviar"
      >
        <span class="texto-2">Reenviar a los representantes del padrón:</span>
        <label class="casilla"><input
          v-model="whatsapp"
          type="checkbox"
        > WhatsApp</label>
        <label class="casilla"><input
          v-model="correo"
          type="checkbox"
        > Correo</label>
        <HudBoton
          tipo="submit"
          variante="secundario"
          :cargando="reenvio.cargando.value"
          :deshabilitado="!whatsapp && !correo"
        >
          Reenviar la convocatoria
        </HudBoton>
        <HudBoton
          v-if="entidad.tienePermiso('asambleas.registrar')"
          variante="fantasma"
          @click="imprimiendo = true"
        >
          <IImprimir aria-hidden="true" /> Imprimir rótulos
        </HudBoton>
      </form>
      <p
        v-if="reenviado"
        class="ok"
        role="status"
      >
        {{ reenviado }}
      </p>
      <p
        v-if="reenvio.error.value"
        class="error"
        role="alert"
      >
        {{ reenvio.error.value }}
      </p>
      <p class="texto-2">
        {{ entregadas }} de {{ lista.length }} envíos confirmados.
      </p>
      <p class="texto-2">
        WhatsApp se confirma con el acuse de entrega. El correo no tiene acuse de lectura: queda «Enviado» y pasa a «Recibido»
        cuando la persona abre el enlace de su correo y confirma.
      </p>
      <ul
        class="tarjetas"
        aria-label="Constancias de envío"
      >
        <li
          v-for="(c, i) in lista"
          :key="i"
        >
          <span class="codigo">
            <span><span class="rotulo-codigo">Código</span> <strong>{{ c.codigos_bienes.join(', ') || 'Sin bienes' }}</strong></span>
            <HudInsignia :tono="estadoConstancia(c).tono">
              {{ estadoConstancia(c).texto }}
            </HudInsignia>
          </span>
          <span class="propietario">{{ c.nombre }}</span>
          <span class="contacto">{{ c.canal === 'whatsapp' ? 'WhatsApp' : 'Correo' }}{{ c.enviado_en ? ` · ${fechaHora(c.enviado_en, zona)}` : '' }}</span>
          <span
            v-if="c.recibido_en"
            class="contacto"
          >Recibido {{ fechaHora(c.recibido_en, zona) }}</span>
        </li>
      </ul>
    </template>
  </HudPanel>

  <HudPanel
    v-if="conRegistro && entidad.tienePermiso('asambleas.convocar')"
    :etiqueta="presencial ? 'Código para adelantar el registro' : 'Código de registro de asistentes remotos'"
  >
    <p
      v-if="presencial"
      class="texto-2"
    >
      Cada inmueble tiene un código personal para esta asamblea. Llega en el correo de la convocatoria con el enlace de registro: la
      persona adelanta sus datos y, el día de la asamblea, la mesa aprueba su ingreso con ella presente. No cuenta para el quórum hasta
      que la mesa lo aprueba; quien no adelantó nada se registra en la mesa como siempre. No hace falta imprimir los códigos. Tres errores
      seguidos bloquean el inmueble 15 minutos.
    </p>
    <p
      v-else
      class="texto-2"
    >
      Cada inmueble tiene un código personal para esta asamblea. Llega en el correo de la convocatoria con el enlace de registro; quien no
      tiene correo lo recibe en una tarjeta impresa. La persona se registra con ese código, la mesa lo valida y no recibe mensajes hasta que
      se inicie la asamblea. Tres errores seguidos bloquean el inmueble 15 minutos.
    </p>
    <QrCompartir
      :texto="enlaceRegistro"
      mensaje="Regístrese para la asamblea con el código de su inmueble:"
      nombre-archivo="registro-asamblea.png"
      descripcion="Código QR de la página de registro de la asamblea"
    />
    <div class="botones">
      <HudBoton
        v-if="!presencial"
        variante="secundario"
        :cargando="hojaCodigos.cargando.value"
        @click="hojaCodigos.ejecutar()"
      >
        <IImprimir aria-hidden="true" /> Hoja de códigos (PDF)
      </HudBoton>
      <HudBoton
        variante="fantasma"
        @click="regenerando = true"
      >
        Regenerar los códigos
      </HudBoton>
    </div>
    <p
      v-if="regenerado"
      class="ok"
      role="status"
    >
      {{ regenerado }}
    </p>
    <p
      v-if="hojaCodigos.error.value"
      class="error"
      role="alert"
    >
      {{ hojaCodigos.error.value }}
    </p>
  </HudPanel>
  <HudPanel
    v-if="conRegistro && entidad.tienePermiso('asambleas.registrar')"
    etiqueta="Registros por validar"
  >
    <RegistrosPorValidar
      :entidad-id="entidadId"
      :reunion-id="reunionId"
      :modalidad="modalidad"
      :exige-soporte="exigeSoporte ?? false"
      :registro-abierto="registroAbierto ?? false"
      @cambio="(texto) => (validado = texto)"
    />
    <p
      v-if="validado"
      class="ok"
      role="status"
    >
      {{ validado }}
    </p>
  </HudPanel>
  <HudDialogo
    v-model:abierto="regenerando"
    titulo="Regenerar los códigos de registro"
  >
    <p>Los códigos que ya se enviaron o imprimieron dejan de servir. Use esto solo si se filtraron.</p>
    <p
      v-if="regenerar.error.value"
      class="error"
      role="alert"
    >
      {{ regenerar.error.value }}
    </p>
    <template #acciones>
      <HudBoton
        variante="fantasma"
        @click="regenerando = false"
      >
        Cancelar
      </HudBoton>
      <HudBoton
        :cargando="regenerar.cargando.value"
        @click="confirmarRegenerar"
      >
        Regenerar
      </HudBoton>
    </template>
  </HudDialogo>

  <ImprimirRotulos
    v-model:abierto="imprimiendo"
    :entidad-id="entidadId"
    :reunion-id="reunionId"
  />

  <HudPanel
    v-if="entidad.tienePermiso('asambleas.convocar')"
    etiqueta="Videos de la proyección"
  >
    <VideosProyeccion
      :entidad-id="entidadId"
      :reunion-id="reunionId"
      editable
    />
  </HudPanel>

  <HudPanel
    v-if="moraEditable"
    etiqueta="Bienes en mora"
  >
    <form
      class="campos"
      @submit.prevent="guardarMorosos"
    >
      <HudCampo
        v-model="codigos"
        etiqueta="Códigos de los bienes en mora"
        multilinea
        ayuda="Separe los códigos con espacios, comas o saltos de línea (T1-101, T2-302). Reemplaza la lista anterior."
      />
      <p
        v-if="resultado"
        class="ok"
        role="status"
      >
        {{ resultado.marcados }} bien(es) marcados en mora.{{ resultado.no_encontrados.length ? ` No se encontraron: ${resultado.no_encontrados.join(', ')}.` : '' }}
      </p>
      <p
        v-if="morosos.error.value"
        class="error"
        role="alert"
      >
        {{ morosos.error.value }}
      </p>
      <div class="botones">
        <HudBoton
          tipo="submit"
          variante="secundario"
          :cargando="morosos.cargando.value"
        >
          Marcar en mora
        </HudBoton>
      </div>
    </form>
  </HudPanel>
</template>

<style scoped src="../vistas/asambleas.css"></style>
<style scoped>
.reenvio {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 14px;
}

.tarjetas {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 230px), 1fr));
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.tarjetas > li {
  display: grid;
  align-content: start;
  gap: 3px;
  padding: 10px 12px;
  border: 1px solid var(--linea);
  background: var(--superficie);
}

.codigo {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 8px;
}

.rotulo-codigo {
  color: var(--texto-2);
  font-size: 13px;
}

.propietario,
.contacto {
  overflow-wrap: anywhere;
}

.contacto {
  color: var(--texto-2);
  font-size: 13px;
}

</style>
