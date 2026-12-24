<script setup lang="ts">
/**
 * Cierre del registro en la mesa: cerrarlo, reabrirlo o autorizar ingresos tardíos. La mesa la opera
 * normalmente un tercero que ejecuta pero no autoriza: reabrir y dejar entrar a un tardío preguntan
 * siempre quién autoriza (y un comentario opcional). La autorización de tardíos (`v-model:autorizacion`)
 * vale para las próximas personas que registre esta mesa, hasta quitarla o reabrir el registro.
 */
import { computed, ref, watch } from 'vue'
import type { AutorizacionGuardada, AutorizacionRegistro } from '@/api/tipos'
import { useAccion } from '@/composables/useAccion'
import { fechaHora } from '@/formato/fechas'
import HudBoton from '@/hud/componentes/HudBoton.vue'
import HudCampo from '@/hud/componentes/HudCampo.vue'
import HudDialogo from '@/hud/componentes/HudDialogo.vue'
import HudInsignia from '@/hud/componentes/HudInsignia.vue'
import { useEntidad } from '@/stores/entidad'
import { autorizacionesRegistro, transicionReunion } from '../api'

const props = defineProps<{ entidadId: string; reunionId: string; cerradoEn: string | null }>()
const emit = defineEmits<{ cambio: [texto: string] }>()
const autorizacion = defineModel<AutorizacionRegistro | null>('autorizacion', { required: true })

const entidad = useEntidad()
const zona = computed(() => entidad.zonaHoraria)
const puedeConducir = computed(() => entidad.tienePermiso('asambleas.conducir'))

const cerrar = useAccion(() => transicionReunion(props.entidadId, props.reunionId, 'cerrar_registro'))
const reabrir = useAccion((_c, a: AutorizacionRegistro) => transicionReunion(props.entidadId, props.reunionId, 'reabrir_registro', undefined, a))

// Reaperturas ya hechas (los tardíos muestran su autorización en la lista de asistentes).
const reaperturas = ref<AutorizacionGuardada[]>([])
async function cargarReaperturas() {
  const todas = await autorizacionesRegistro(props.entidadId, props.reunionId).catch(() => null)
  if (todas) reaperturas.value = todas.filter((a) => !a.asistente_id)
}
// También cuando lo cierra o reabre otra mesa: una autorización vieja no pasa al siguiente cierre.
watch([() => props.reunionId, () => props.cerradoEn], () => {
  autorizacion.value = null
  void cargarReaperturas()
}, { immediate: true })

// Diálogo «¿Quién autoriza?»
type Motivo = 'reabrir' | 'tardio'
const TEXTO: Record<Motivo, { titulo: string; ayuda: string; boton: string }> = {
  reabrir: { titulo: 'Reabrir el registro', ayuda: 'Desde ahora la mesa vuelve a registrar a cualquier persona.', boton: 'Reabrir el registro' },
  tardio: { titulo: 'Autorizar ingreso tardío', ayuda: 'El registro sigue cerrado. Vale para las próximas personas que registre, hasta que la quite.', boton: 'Autorizar' },
}
const abierto = ref(false)
const motivo = ref<Motivo>('reabrir')
const quien = ref('')
const comentario = ref('')
const intentado = ref(false)
const errorQuien = computed(() => (intentado.value && !quien.value.trim() ? 'Escriba quién autoriza.' : null))

function preguntar(m: Motivo) {
  motivo.value = m
  quien.value = comentario.value = ''
  intentado.value = false
  reabrir.reiniciar()
  abierto.value = true
}

async function confirmar() {
  intentado.value = true
  if (!quien.value.trim()) return
  const a: AutorizacionRegistro = { autorizado_por: quien.value.trim(), comentario: comentario.value.trim() || null }
  if (motivo.value === 'reabrir') {
    if (!(await reabrir.ejecutar(a)).ok) return
    emit('cambio', `Registro reabierto. Autorizó: ${a.autorizado_por}.`)
  } else {
    autorizacion.value = a
  }
  abierto.value = false
}

async function cerrarRegistro() {
  if ((await cerrar.ejecutar()).ok) emit('cambio', 'Registro cerrado: solo entra quien traiga una autorización.')
}
</script>

<template>
  <section
    class="aviso campos"
    aria-label="Cierre del registro"
  >
    <template v-if="cerradoEn">
      <p>
        <HudInsignia tono="aviso">
          Registro cerrado
        </HudInsignia>
        Desde {{ fechaHora(cerradoEn, zona) }}. Nadie nuevo entra al quórum sin autorización. A los asistentes ya registrados no se les agregan inmuebles.
      </p>
      <template v-if="puedeConducir">
        <p
          v-if="autorizacion"
          role="status"
        >
          Ingresos tardíos autorizados por <strong>{{ autorizacion.autorizado_por }}</strong>{{ autorizacion.comentario ? ` · ${autorizacion.comentario}` : '' }}. Vale para las próximas personas que registre.
        </p>
        <div class="botones">
          <HudBoton
            v-if="autorizacion"
            variante="secundario"
            @click="autorizacion = null"
          >
            Dejar de autorizar
          </HudBoton>
          <HudBoton
            v-else
            variante="secundario"
            @click="preguntar('tardio')"
          >
            Autorizar ingreso tardío
          </HudBoton>
          <HudBoton
            variante="secundario"
            @click="preguntar('reabrir')"
          >
            Reabrir el registro
          </HudBoton>
        </div>
      </template>
      <p v-else>
        Pídale a quien conduce la asamblea que registre la autorización o reabra el registro.
      </p>
    </template>
    <HudBoton
      v-else-if="puedeConducir"
      variante="fantasma"
      :cargando="cerrar.cargando.value"
      @click="cerrarRegistro"
    >
      Cerrar el registro
    </HudBoton>
    <p
      v-if="cerrar.error.value"
      class="error"
      role="alert"
    >
      {{ cerrar.error.value }}
    </p>
    <ul
      v-if="reaperturas.length"
      class="lista"
      aria-label="Reaperturas del registro"
    >
      <li
        v-for="a in reaperturas"
        :key="a.id"
      >
        <small>Reabierto {{ fechaHora(a.registrada_en, zona) }} · autorizó: {{ a.autorizado_por }}{{ a.comentario ? ` · ${a.comentario}` : '' }}</small>
      </li>
    </ul>

    <HudDialogo
      v-model:abierto="abierto"
      :titulo="TEXTO[motivo].titulo"
    >
      <form
        id="formulario-autorizar-registro"
        class="campos"
        novalidate
        @submit.prevent="confirmar"
      >
        <p class="texto-2">
          {{ TEXTO[motivo].ayuda }}
        </p>
        <HudCampo
          v-model="quien"
          etiqueta="¿Quién autoriza?"
          ayuda="Nombre y cargo de quien da la orden, no de quien opera la mesa."
          autocompletar="off"
          requerido
          :maximo="200"
          :error="errorQuien"
        />
        <HudCampo
          v-model="comentario"
          etiqueta="Comentario (opcional)"
          multilinea
          :maximo="500"
        />
        <p
          v-if="reabrir.error.value"
          class="error"
          role="alert"
        >
          {{ reabrir.error.value }}
        </p>
      </form>
      <template #acciones>
        <HudBoton
          variante="fantasma"
          @click="abierto = false"
        >
          Cancelar
        </HudBoton>
        <HudBoton
          tipo="submit"
          form="formulario-autorizar-registro"
          :cargando="reabrir.cargando.value"
        >
          {{ TEXTO[motivo].boton }}
        </HudBoton>
      </template>
    </HudDialogo>
  </section>
</template>

<style scoped src="../vistas/asambleas.css"></style>
