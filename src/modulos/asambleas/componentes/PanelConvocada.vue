<script setup lang="ts">
/**
 * Después de convocar: el reenvío de la convocatoria (arriba), las constancias de envío con su
 * acuse (prueba de la convocatoria; una tarjeta por persona, en el orden de los bienes), la
 * impresión de rótulos y los bienes en mora (por códigos o planilla), que se pueden marcar hasta
 * que se instale.
 */
import { computed, onMounted, ref } from 'vue'
import { mensajeDeError } from '@/api/errores'
import type { Constancia, ResultadoMorosos } from '@/api/tipos'
import { useAccion } from '@/composables/useAccion'
import { fechaHora } from '@/formato/fechas'
import HudBoton from '@/hud/componentes/HudBoton.vue'
import HudCampo from '@/hud/componentes/HudCampo.vue'
import HudEstado from '@/hud/componentes/HudEstado.vue'
import HudInsignia from '@/hud/componentes/HudInsignia.vue'
import HudPanel from '@/hud/componentes/HudPanel.vue'
import { useEntidad } from '@/stores/entidad'
import IImprimir from '~icons/tabler/printer'
import { constancias, marcarMorosos, reenviarConvocatoria } from '../api'
import ImprimirRotulos from './ImprimirRotulos.vue'
import { constanciaEntregada, estadoConstancia } from '../reglas'

const props = defineProps<{ entidadId: string; reunionId: string; moraEditable: boolean; reenviable?: boolean }>()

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

  <ImprimirRotulos
    v-model:abierto="imprimiendo"
    :entidad-id="entidadId"
    :reunion-id="reunionId"
  />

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
