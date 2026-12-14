<script setup lang="ts">
/** Nombre de la persona que tiene la sesión abierta (`GET /yo`); si no llega, no ocupa espacio. */
import { onMounted } from 'vue'
import { useCuenta } from '@/stores/cuenta'

const cuenta = useCuenta()

onMounted(() => cuenta.asegurar().catch(() => undefined))
</script>

<template>
  <p
    v-if="cuenta.perfil"
    class="nombre-usuario"
    :title="cuenta.perfil.nombre"
  >
    <span class="solo-lector">Sesión de </span>{{ cuenta.perfil.nombre }}
  </p>
</template>

<style scoped>
.nombre-usuario {
  min-width: 0;
  margin: 0;
  overflow: hidden;
  color: var(--texto-2);
  font-weight: 600;
  white-space: nowrap;
  text-overflow: ellipsis;
}
</style>
