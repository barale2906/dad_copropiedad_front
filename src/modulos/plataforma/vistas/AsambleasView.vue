<script setup lang="ts">
/**
 * Seguimiento de las asambleas de todos los clientes. «Gestionar» entra a la copropiedad y abre
 * la asamblea con sus pantallas normales: cada acción queda con sus permisos y su auditoría allí.
 * Sin permisos en el cliente, se ofrece su ficha para abrir un acceso de soporte.
 */
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import type { AsambleaPlataforma } from '@/api/tipos'
import { useListado } from '@/composables/useListado'
import { fechaHora } from '@/formato/fechas'
import HudBoton from '@/hud/componentes/HudBoton.vue'
import HudCampo from '@/hud/componentes/HudCampo.vue'
import HudCargarMas from '@/hud/componentes/HudCargarMas.vue'
import HudEstado from '@/hud/componentes/HudEstado.vue'
import HudInsignia from '@/hud/componentes/HudInsignia.vue'
import HudSelector from '@/hud/componentes/HudSelector.vue'
import { ESTADO_REUNION, GRUPO_REUNION, type GrupoDeReunion, TIPO_REUNION } from '@/modulos/asambleas/reglas'
import { useEntidad } from '@/stores/entidad'
import { useSesion } from '@/stores/sesion'
import IGestionar from '~icons/tabler/arrow-right'
import { listarAsambleas } from '../api-clientes'

const router = useRouter()
const sesion = useSesion()
const entidad = useEntidad()

const filtros = ref<{ q: string; grupo: GrupoDeReunion | '' }>({ q: '', grupo: '' })
const listado = useListado((despues, f: { q?: string; grupo?: GrupoDeReunion | '' }) => listarAsambleas(despues, f), { filtros })
const opcionesGrupo = [
  { valor: '', etiqueta: 'Todas' },
  ...(Object.keys(GRUPO_REUNION) as GrupoDeReunion[]).map((g) => ({ valor: g, etiqueta: GRUPO_REUNION[g] })),
]

const sinAcceso = ref<AsambleaPlataforma | null>(null)
const entrando = ref('')

async function gestionar(a: AsambleaPlataforma) {
  sinAcceso.value = null
  entrando.value = a.id
  const plataforma = entidad.activa?.entidad_id ?? ''
  try {
    await entidad.entrar(a.entidad_id)
  } catch {
    sinAcceso.value = a
    return
  } finally {
    entrando.value = ''
  }
  sesion.entrarDesdeOperacion(plataforma)
  await router.push({ name: 'modulo', params: { entidadId: a.entidad_id, seccion: 'asambleas', accion: 'reuniones', id: a.id } })
}
</script>

<template>
  <section aria-labelledby="titulo-asambleas">
    <h1 id="titulo-asambleas">
      Asambleas de los clientes
    </h1>
    <div class="filtros">
      <HudCampo
        v-model="filtros.q"
        etiqueta="Cliente"
        ayuda="Parte del nombre de la copropiedad."
      />
      <HudSelector
        v-model="filtros.grupo"
        etiqueta="Mostrar"
        :opciones="opcionesGrupo"
      />
    </div>
    <p
      v-if="sinAcceso"
      class="aviso"
      role="alert"
    >
      No tiene permisos en {{ sinAcceso.entidad }}.
      <RouterLink :to="{ name: 'modulo', params: { ...$route.params, accion: 'clientes', id: sinAcceso.entidad_id } }">
        Abra un acceso de soporte o asígnese un rol en su ficha
      </RouterLink>.
    </p>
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
      v-else-if="listado.estado.value === 'vacio'"
      estado="vacio"
      mensaje="No hay asambleas con ese filtro."
    />
    <template v-else>
      <ul aria-label="Asambleas de los clientes">
        <li
          v-for="a in listado.filas.value"
          :key="a.id"
        >
          <HudInsignia :tono="ESTADO_REUNION[a.estado].tono">
            {{ ESTADO_REUNION[a.estado].texto }}
          </HudInsignia>
          <span class="crece">
            <strong>{{ a.entidad }}</strong>
            <span>{{ a.titulo }}</span>
            <small>{{ fechaHora(a.fecha_programada, a.zona_horaria) }} · {{ TIPO_REUNION[a.tipo] }}</small>
          </span>
          <HudBoton
            variante="secundario"
            :cargando="entrando === a.id"
            @click="gestionar(a)"
          >
            <IGestionar aria-hidden="true" /> Gestionar<span class="solo-lector"> «{{ a.titulo }}» de {{ a.entidad }}</span>
          </HudBoton>
        </li>
      </ul>
      <HudCargarMas
        :hay-mas="listado.hayMas.value"
        :cargando="listado.cargando.value"
        @cargar="listado.cargarMas()"
      />
    </template>
  </section>
</template>

<style scoped>
section {
  display: grid;
  gap: 16px;
}

h1 {
  font-size: clamp(24px, 5vw, 34px);
}

.filtros {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr));
  gap: 12px;
  align-items: start;
}

ul {
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 12px;
  padding: 12px 14px;
  border: 1px solid var(--linea);
  background: var(--superficie);
}

.crece {
  display: grid;
  flex: 1 1 220px;
  gap: 2px;
}

small {
  color: var(--texto-3);
}

.aviso {
  margin: 0;
  padding: 10px 14px;
  border-left: 3px solid var(--ambar);
  background: color-mix(in srgb, var(--ambar) 10%, transparent);
}

.aviso a {
  color: var(--cian);
}
</style>
