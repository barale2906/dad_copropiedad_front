<script setup lang="ts">
/**
 * La mesa corrige los datos de un registro adelantado que sigue pendiente (nombre, documento, celular
 * o correo mal escritos) antes de aprobarlo. Con el documento corregido, la aprobación lo vuelve a
 * comparar con el propietario del padrón. Un registro ya aprobado o rechazado no se edita.
 */
import { computed, ref, watch } from 'vue'
import type { FilaAutorregistro } from '@/api/tipos'
import { useAccion } from '@/composables/useAccion'
import HudBoton from '@/hud/componentes/HudBoton.vue'
import HudCampo from '@/hud/componentes/HudCampo.vue'
import HudDialogo from '@/hud/componentes/HudDialogo.vue'
import { corregirAutorregistro } from '../api'

const props = defineProps<{ entidadId: string; reunionId: string; fila: FilaAutorregistro | null }>()
const emit = defineEmits<{ corregido: [fila: FilaAutorregistro] }>()
const abierto = defineModel<boolean>('abierto', { required: true })

const nombre = ref('')
const documento = ref('')
const telefono = ref('')
const correo = ref('')
const intentado = ref(false)

const errores = computed(() => ({
  nombre: intentado.value && !nombre.value.trim() ? 'Escriba el nombre.' : null,
  documento: intentado.value && !documento.value.trim() ? 'Escriba el documento.' : null,
  contacto: intentado.value && !telefono.value.trim() && !correo.value.trim() ? 'Escriba un celular o un correo para contactarlo.' : null,
}))

const guardar = useAccion(() =>
  corregirAutorregistro(props.entidadId, props.reunionId, props.fila?.id ?? '', {
    nombre: nombre.value.trim(),
    documento: documento.value.trim(),
    telefono: telefono.value.trim() || null,
    correo: correo.value.trim() || null,
  }),
)

// Al abrir se parte de lo que escribió la persona.
watch(abierto, (v) => {
  if (!v || !props.fila) return
  nombre.value = props.fila.nombre
  documento.value = props.fila.documento
  telefono.value = props.fila.telefono ?? ''
  correo.value = props.fila.correo ?? ''
  intentado.value = false
  guardar.reiniciar()
})

async function confirmar() {
  intentado.value = true
  const f = props.fila
  if (!f || Object.values(errores.value).some(Boolean)) return
  if (!(await guardar.ejecutar()).ok) return
  abierto.value = false
  emit('corregido', f)
}
</script>

<template>
  <HudDialogo
    v-model:abierto="abierto"
    :titulo="fila ? `Corregir el registro de ${fila.codigo_bien}` : ''"
  >
    <form
      id="formulario-corregir-registro"
      class="campos"
      novalidate
      @submit.prevent="confirmar"
    >
      <p class="texto-2">
        Cambie lo que la persona escribió mal. Al aprobar, el documento se compara de nuevo con el propietario del padrón.
      </p>
      <HudCampo
        v-model="nombre"
        etiqueta="Nombre"
        autocompletar="off"
        :error="errores.nombre"
      />
      <HudCampo
        v-model="documento"
        etiqueta="Documento"
        autocompletar="off"
        :error="errores.documento"
      />
      <HudCampo
        v-model="telefono"
        etiqueta="Celular"
        tipo="tel"
        autocompletar="off"
      />
      <HudCampo
        v-model="correo"
        etiqueta="Correo"
        tipo="email"
        autocompletar="off"
        :error="errores.contacto"
      />
      <p
        v-if="guardar.error.value"
        class="error"
        role="alert"
      >
        {{ guardar.error.value }}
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
        form="formulario-corregir-registro"
        :cargando="guardar.cargando.value"
      >
        Guardar
      </HudBoton>
    </template>
  </HudDialogo>
</template>

<style scoped src="../vistas/asambleas.css"></style>
