<script setup lang="ts">
/** Importar planillas: bienes privados (con propietarios y coeficientes), censo, mascotas y vehículos. */
import { usePestana } from '@/composables/usePestana'
import HudPestanas from '@/hud/componentes/HudPestanas.vue'
import ImportarBienes from '../componentes/ImportarBienes.vue'
import CargaPlanilla from '../componentes/CargaPlanilla.vue'
import { CARGAS } from '../cargas'

const PESTANAS = [
  { id: 'bienes', texto: 'Bienes privados' },
  { id: 'censo', texto: 'Censo' },
  { id: 'mascotas', texto: 'Mascotas' },
  { id: 'vehiculos', texto: 'Vehículos' },
] as const
const pestana = usePestana(PESTANAS)
</script>

<template>
  <section class="planillas" aria-labelledby="titulo-importar">
    <header>
      <h1 id="titulo-importar">Importar planillas</h1>
    </header>
    <HudPestanas :pestanas="PESTANAS" etiqueta="Qué importar" />
    <ImportarBienes v-if="pestana === 'bienes'" />
    <CargaPlanilla v-else :key="pestana" :carga="CARGAS[pestana]" />
  </section>
</template>

<style scoped>
.planillas {
  display: grid;
  gap: 16px;
}

h1 {
  font-size: clamp(24px, 3.5vw, 34px);
}
</style>
