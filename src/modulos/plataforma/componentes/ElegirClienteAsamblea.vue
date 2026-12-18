<script setup lang="ts">
/**
 * Elegir la copropiedad en la que se va a crear una asamblea: solo las activas con el módulo de
 * asambleas contratado. Si la cuenta no tiene permisos en la elegida, lo decide quien la recibe
 * (al entrar a la copropiedad se comprueban sus permisos reales).
 */
import { computed, ref } from 'vue'
import type { EntidadPlataforma } from '@/api/tipos'
import { useListado } from '@/composables/useListado'
import HudCampo from '@/hud/componentes/HudCampo.vue'
import HudCargarMas from '@/hud/componentes/HudCargarMas.vue'
import HudEstado from '@/hud/componentes/HudEstado.vue'
import { listarEntidades } from '../api-clientes'

const emit = defineEmits<{ elegir: [cliente: EntidadPlataforma] }>()

const filtros = ref({ q: '' })
const listado = useListado(
  (despues, f: { q: string }) => listarEntidades(despues, { q: f.q, tipo: 'propiedad_horizontal', estado: 'activa' }),
  { filtros },
)
const clientes = computed(() => listado.filas.value.filter((c) => c.modulos.includes('asambleas')))
</script>

<template>
  <div class="elegir">
    <HudCampo
      v-model="filtros.q"
      etiqueta="Cliente"
      tipo="search"
      autocompletar="off"
      ayuda="Parte del nombre o el NIT de la copropiedad."
    />
    <HudEstado
      v-if="listado.estado.value === 'cargando'"
      estado="cargando"
    />
    <HudEstado
      v-else-if="listado.estado.value === 'error'"
      estado="error"
      :mensaje="listado.error.value ?? undefined"
      @reintentar="listado.recargar()"
    />
    <HudEstado
      v-else-if="clientes.length === 0 && !listado.hayMas.value"
      estado="vacio"
      mensaje="No hay copropiedades activas con asambleas que coincidan."
    />
    <template v-else>
      <ul aria-label="Copropiedades con asambleas">
        <li
          v-for="c in clientes"
          :key="c.id"
        >
          <button
            type="button"
            @click="emit('elegir', c)"
          >
            <strong>{{ c.nombre }}</strong>
            <small v-if="c.nit">NIT {{ c.nit }}</small>
          </button>
        </li>
      </ul>
      <HudCargarMas
        :hay-mas="listado.hayMas.value"
        :cargando="listado.cargando.value"
        @cargar="listado.cargarMas()"
      />
    </template>
  </div>
</template>

<style scoped>
.elegir {
  display: grid;
  gap: 12px;
}

ul {
  display: grid;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

button {
  display: grid;
  width: 100%;
  gap: 2px;
  padding: 10px 12px;
  border: 1px solid var(--linea);
  background: var(--superficie);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

button:hover,
button:focus-visible {
  border-color: var(--cian);
}

small {
  color: var(--texto-3);
}
</style>
