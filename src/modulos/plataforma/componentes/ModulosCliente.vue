<script setup lang="ts">
/**
 * Módulos contratados de un cliente: encender o apagar cada uno desde ahora (venta por módulo).
 * El de asambleas no se apaga con una asamblea programada o en curso (409 `conflicto`): el
 * mensaje del backend se muestra con un enlace a la lista de asambleas para cerrarla o cancelarla.
 */
import { computed, ref } from 'vue'
import type { EntidadPlataforma, Modulo } from '@/api/tipos'
import { useAccion } from '@/composables/useAccion'
import HudAccion from '@/hud/componentes/HudAccion.vue'
import HudInsignia from '@/hud/componentes/HudInsignia.vue'
import { habilitarModulo, terminarModulo } from '../api-clientes'
import { modulosDe, NOMBRE_MODULO, textoCobro } from '../reglas'

const props = defineProps<{ cliente: EntidadPlataforma; puedeGestionar: boolean }>()
const emit = defineEmits<{ cambio: [modulos: Modulo[]] }>()

const enCurso = ref<Modulo | null>(null)
/** Último módulo que se intentó cambiar (el aviso de un conflicto depende de cuál fue). */
const intentado = ref<Modulo | null>(null)
const resultado = ref<string | null>(null)
const modulos = computed(() => modulosDe(props.cliente.tipo))
const activo = (m: Modulo) => props.cliente.modulos.includes(m)

/** Al habilitar devuelve el periodo (con la línea de cobro si se agregó); al apagar, `null`. */
const cambiar = useAccion(async (_clave, m: Modulo) => {
  if (activo(m)) {
    await terminarModulo(props.cliente.id, m)
    return null
  }
  return habilitarModulo(props.cliente.id, m)
})

async function alternar(m: Modulo) {
  enCurso.value = m
  intentado.value = m
  resultado.value = null
  const r = await cambiar.ejecutar(m)
  enCurso.value = null
  if (!r.ok) return
  const encendido = !activo(m)
  emit('cambio', encendido ? [...props.cliente.modulos, m] : props.cliente.modulos.filter((x) => x !== m))
  resultado.value = encendido
    ? `${NOMBRE_MODULO[m]} quedó habilitado desde ahora. ${textoCobro(r.valor)}`
    : `${NOMBRE_MODULO[m]} quedó apagado desde ahora; su historial se conserva.`
}
</script>

<template>
  <ul class="lista">
    <li
      v-for="m in modulos"
      :key="m"
    >
      <span class="crece">
        <strong>{{ NOMBRE_MODULO[m] }}</strong>
      </span>
      <HudInsignia :tono="activo(m) ? 'exito' : 'neutro'">
        {{ activo(m) ? 'Contratado' : 'Sin contratar' }}
      </HudInsignia>
      <HudAccion
        v-if="puedeGestionar"
        :icono="activo(m) ? 'desactivar' : 'activar'"
        :cargando="enCurso === m"
        @click="alternar(m)"
      >
        {{ activo(m) ? 'Apagar' : 'Habilitar' }}<span class="solo-lector"> {{ NOMBRE_MODULO[m] }}</span>
      </HudAccion>
    </li>
  </ul>
  <p
    v-if="resultado"
    class="ok"
    role="status"
  >
    {{ resultado }}
  </p>
  <p
    v-if="cambiar.error.value"
    class="error"
    role="alert"
  >
    {{ cambiar.error.value }}
    <RouterLink
      v-if="cambiar.codigo.value === 'conflicto' && intentado === 'asambleas'"
      :to="{ name: 'modulo', params: { ...$route.params, seccion: 'plataforma', accion: 'asambleas', id: '' } }"
    >
      Ver las asambleas de los clientes
    </RouterLink>
  </p>
</template>

<style scoped src="@/hud/estilos/modulo.css"></style>
