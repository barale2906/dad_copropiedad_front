<script setup lang="ts">
/**
 * Cambios del censo de toda la PH (se abre desde «Bienes privados»): propuestas de residentes y
 * propietarios por aprobar, campañas de actualización por WhatsApp y alertas.
 */
import { computed } from 'vue'
import { usePestana } from '@/composables/usePestana'
import HudPestanas from '@/hud/componentes/HudPestanas.vue'
import { useEntidad } from '@/stores/entidad'
import IVolver from '~icons/tabler/arrow-left'
import PanelAlertas from '../componentes/PanelAlertas.vue'
import PanelCampanas from '../componentes/PanelCampanas.vue'
import PropuestasCenso from '../componentes/PropuestasCenso.vue'

const entidad = useEntidad()

const PESTANAS = computed(() => [
  ...(entidad.tienePermiso('censo.aprobar')
    ? [{ id: 'propuestas' as const, texto: 'Propuestas' }]
    : []),
  ...(entidad.tienePermiso('censo.ver')
    ? [
        { id: 'campanas' as const, texto: 'Campañas' },
        { id: 'alertas' as const, texto: 'Alertas' },
      ]
    : []),
])
const pestana = usePestana(PESTANAS.value)
</script>

<template>
  <section class="cambios-censo" aria-labelledby="titulo-cambios">
    <header>
      <RouterLink
        :to="{ name: 'modulo', params: { ...$route.params, accion: 'bienes', id: '' } }"
        class="volver"
      >
        <IVolver aria-hidden="true" /> Bienes privados
      </RouterLink>
      <h1 id="titulo-cambios">Cambios del censo</h1>
      <p class="texto-2">
        Lo que proponen residentes y propietarios solo entra al censo cuando se aprueba.
      </p>
    </header>
    <HudPestanas :pestanas="PESTANAS" etiqueta="Secciones de cambios del censo" />
    <PropuestasCenso v-if="pestana === 'propuestas'" />
    <PanelCampanas v-else-if="pestana === 'campanas'" />
    <PanelAlertas v-else-if="pestana === 'alertas'" />
  </section>
</template>

<style scoped>
.cambios-censo {
  display: grid;
  gap: 16px;
}

h1 {
  font-size: clamp(24px, 3.5vw, 34px);
}

.volver {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 40px;
  color: var(--cian);
}

.texto-2 {
  margin: 4px 0 0;
  color: var(--texto-2);
}
</style>
