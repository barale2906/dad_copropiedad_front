<script setup lang="ts">
/**
 * Formulario para editar un usuario dentro de su detalle (solo presenta y emite lo que cambió).
 * Lo que no se puede cambiar (`puede_cambiar_*`, lo decide el backend) se muestra como texto.
 */
import { computed, reactive, ref } from 'vue'
import type { CambiosUsuario, DetalleDeUsuario } from '@/api/tipos'
import { cambiosDe, formularioDe } from '@/formato/usuarios'
import HudBoton from './HudBoton.vue'
import HudCampo from './HudCampo.vue'

const props = withDefaults(defineProps<{ datos: DetalleDeUsuario; cargando?: boolean; error?: string | null }>(), {
  cargando: false,
  error: null,
})
const emit = defineEmits<{ guardar: [cambios: CambiosUsuario]; cancelar: [] }>()

const campos = reactive(formularioDe(props.datos))
const intentado = ref(false)

const vacio = (campo: 'nombre' | 'correo' | 'telefono' | 'documento') =>
  intentado.value && !campos[campo].trim() && formularioDe(props.datos)[campo]
    ? 'No se puede dejar vacío: escriba el dato correcto.'
    : null
const correoCambiado = computed(
  () => props.datos.puede_cambiar_correo && campos.correo.trim().toLowerCase() !== (props.datos.correo ?? ''),
)
const motivoCorreo = computed(() =>
  props.datos.contrasena_pendiente
    ? 'La cuenta también se usa fuera de aquí.'
    : 'Ya definió su contraseña y entra con este correo: desde esta pantalla no se cambia.',
)
const avisoCorreo = computed(() => {
  if (!correoCambiado.value) return undefined
  return props.datos.contrasena_pendiente
    ? 'Se enviará un código nuevo a este correo; el anterior dejará de servir.'
    : 'Entrará con este correo y la misma contraseña. Se avisará al correo anterior y al nuevo.'
})

function enviar() {
  intentado.value = true
  if ((['nombre', 'correo', 'telefono', 'documento'] as const).some(vacio)) return
  const cambios = cambiosDe(props.datos, campos)
  if (cambios) emit('guardar', cambios)
  else emit('cancelar')
}
</script>

<template>
  <form
    class="edicion"
    aria-label="Editar datos del usuario"
    @submit.prevent="enviar"
  >
    <HudCampo
      v-if="datos.puede_cambiar_nombre"
      v-model="campos.nombre"
      etiqueta="Nombre completo"
      autocompletar="off"
      :error="vacio('nombre')"
    />
    <p
      v-else
      class="fijo"
    >
      <strong>Nombre:</strong> {{ datos.nombre }}
      <small>La cuenta también se usa fuera de aquí: el nombre no se cambia desde esta pantalla.</small>
    </p>

    <HudCampo
      v-if="datos.puede_cambiar_correo"
      v-model="campos.correo"
      etiqueta="Correo"
      tipo="email"
      modo-entrada="email"
      autocompletar="off"
      :error="vacio('correo')"
      :ayuda="avisoCorreo"
    />
    <p
      v-else
      class="fijo"
    >
      <strong>Correo:</strong> {{ datos.correo ?? 'Sin correo' }}
      <small>{{ motivoCorreo }}</small>
    </p>

    <HudCampo
      v-model="campos.telefono"
      etiqueta="Teléfono"
      tipo="tel"
      autocompletar="off"
      ayuda="Con el indicativo del país, p. ej. 573001234567."
      :error="vacio('telefono')"
    />
    <HudCampo
      v-model="campos.documento"
      etiqueta="Documento"
      autocompletar="off"
      :error="vacio('documento')"
    />

    <p
      v-if="error"
      class="error"
      role="alert"
    >
      {{ error }}
    </p>
    <div class="botones">
      <HudBoton
        variante="fantasma"
        @click="emit('cancelar')"
      >
        Cancelar
      </HudBoton>
      <HudBoton
        tipo="submit"
        :cargando="cargando"
      >
        Guardar cambios
      </HudBoton>
    </div>
  </form>
</template>

<style scoped>
.edicion {
  display: grid;
  gap: 14px;
}

.fijo {
  display: grid;
  margin: 0;
  overflow-wrap: anywhere;
}

small {
  color: var(--texto-3);
}

.botones {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.error {
  margin: 0;
  color: var(--magenta);
}
</style>
