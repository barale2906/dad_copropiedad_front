<script setup lang="ts">
/**
 * Diálogo para editar los datos de una persona de la PH (contacto, documento, emergencia). Se abre
 * al dar su id en `v-model:persona`. Los datos sensibles (nacimiento, movilidad reducida) solo se
 * muestran y envían a quien puede verlos.
 */
import { computed, ref, watch } from 'vue'
import { mensajeDeError } from '@/api/errores'
import type { Persona, TipoDocumento } from '@/api/tipos'
import { useAccion } from '@/composables/useAccion'
import HudBoton from '@/hud/componentes/HudBoton.vue'
import HudCampo from '@/hud/componentes/HudCampo.vue'
import HudDialogo from '@/hud/componentes/HudDialogo.vue'
import HudEstado from '@/hud/componentes/HudEstado.vue'
import HudFecha from '@/hud/componentes/HudFecha.vue'
import HudSelector from '@/hud/componentes/HudSelector.vue'
import { useEntidad } from '@/stores/entidad'
import { editarPersona, persona as obtenerPersona } from '../api'

/** Id de la persona que se edita; vacío = cerrado. */
const personaId = defineModel<string>('persona', { required: true })
const emit = defineEmits<{ guardada: [persona: Persona] }>()

const entidad = useEntidad()
const id = computed(() => entidad.activa?.entidad_id ?? '')
const abierto = computed({
  get: () => !!personaId.value,
  set: (si: boolean) => {
    if (!si) personaId.value = ''
  },
})

const datos = ref<Persona | null>(null)
const error = ref<string | null>(null)
const OPCIONES_TIPO = (['CC', 'CE', 'TI', 'RC', 'PA', 'PPT', 'NIT'] as TipoDocumento[]).map(
  (t) => ({ valor: t, etiqueta: t }),
)
const v = ref({
  nombre: '',
  tipo_documento: 'CC' as TipoDocumento,
  documento: '',
  telefono: '',
  correo: '',
  contacto: '',
  contacto_tel: '',
  nacimiento: '',
  movilidad: false,
})

const guardar = useAccion(() => {
  const p = datos.value
  const sensibles =
    p && !p.datos_sensibles_ocultos
      ? { fecha_nacimiento: v.value.nacimiento || null, movilidad_reducida: v.value.movilidad }
      : {}
  return editarPersona(id.value, personaId.value, {
    nombre: v.value.nombre.trim(),
    tipo_documento: v.value.tipo_documento,
    documento: v.value.documento.trim() || null,
    telefono: v.value.telefono.trim() || null,
    correo: v.value.correo.trim() || null,
    contacto_emergencia_nombre: v.value.contacto.trim() || null,
    contacto_emergencia_telefono: v.value.contacto_tel.trim() || null,
    ...sensibles,
  })
})

async function cargar() {
  datos.value = null
  error.value = null
  guardar.reiniciar()
  try {
    const p = await obtenerPersona(id.value, personaId.value)
    v.value = {
      nombre: p.nombre,
      tipo_documento: (p.tipo_documento as TipoDocumento | null | undefined) ?? 'CC',
      documento: p.documento ?? '',
      telefono: p.telefono ?? '',
      correo: p.correo ?? '',
      contacto: p.contacto_emergencia_nombre ?? '',
      contacto_tel: p.contacto_emergencia_telefono ?? '',
      nacimiento: p.fecha_nacimiento ?? '',
      movilidad: p.movilidad_reducida,
    }
    datos.value = p
  } catch (e) {
    error.value = mensajeDeError(e)
  }
}

async function enviar() {
  if (!v.value.nombre.trim()) return
  const r = await guardar.ejecutar()
  if (!r.ok) return
  personaId.value = ''
  emit('guardada', r.valor)
}

watch(personaId, (p) => p && cargar(), { immediate: true })
</script>

<template>
  <HudDialogo v-model:abierto="abierto" titulo="Datos de la persona">
    <HudEstado v-if="error" estado="error" :mensaje="error" @reintentar="cargar" />
    <HudEstado v-else-if="abierto && !datos" estado="cargando" />
    <form
      v-else-if="datos"
      id="formulario-persona"
      class="rejilla"
      novalidate
      @submit.prevent="enviar"
    >
      <HudCampo v-model="v.nombre" etiqueta="Nombre" requerido />
      <HudSelector
        v-model="v.tipo_documento"
        etiqueta="Tipo de documento"
        :opciones="OPCIONES_TIPO"
      />
      <HudCampo v-model="v.documento" etiqueta="Documento" />
      <HudCampo v-model="v.telefono" etiqueta="Teléfono" tipo="tel" />
      <HudCampo v-model="v.correo" etiqueta="Correo" tipo="email" />
      <HudCampo v-model="v.contacto" etiqueta="Contacto de emergencia" />
      <HudCampo v-model="v.contacto_tel" etiqueta="Teléfono de emergencia" tipo="tel" />
      <template v-if="!datos.datos_sensibles_ocultos">
        <HudFecha v-model="v.nacimiento" etiqueta="Fecha de nacimiento" />
        <label class="casilla">
          <input v-model="v.movilidad" type="checkbox" />
          Movilidad reducida
        </label>
      </template>
      <p v-else class="texto-2">
        Los datos sensibles están ocultos: requieren el permiso «Ver datos sensibles».
      </p>
      <p v-if="guardar.error.value" class="error" role="alert">
        {{ guardar.error.value }}
      </p>
    </form>
    <template #acciones>
      <HudBoton variante="fantasma" @click="abierto = false"> Cancelar </HudBoton>
      <HudBoton
        tipo="submit"
        form="formulario-persona"
        :cargando="guardar.cargando.value"
        :deshabilitado="!datos"
      >
        Guardar
      </HudBoton>
    </template>
  </HudDialogo>
</template>

<style scoped>
.rejilla {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 210px), 1fr));
  align-items: end;
  gap: 12px 16px;
}

.casilla {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 46px;
}

.casilla input {
  width: 20px;
  height: 20px;
  accent-color: var(--cian);
}

.texto-2,
.error {
  margin: 0;
  grid-column: 1 / -1;
}

.texto-2 {
  color: var(--texto-2);
}

.error {
  color: var(--magenta);
}
</style>
