<script setup lang="ts">
/**
 * Asambleas de la copropiedad (en curso, próximas y anteriores), cada una con los iconos de su
 * gestión, y el detalle de una (`:id`).
 */
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { mensajeDeError } from '@/api/errores'
import type { DetalleReunion, EstadoReunion } from '@/api/tipos'
import { useListado } from '@/composables/useListado'
import { fechaHora } from '@/formato/fechas'
import HudBoton from '@/hud/componentes/HudBoton.vue'
import HudCargarMas from '@/hud/componentes/HudCargarMas.vue'
import HudEstado from '@/hud/componentes/HudEstado.vue'
import HudInsignia from '@/hud/componentes/HudInsignia.vue'
import HudPanel from '@/hud/componentes/HudPanel.vue'
import HudSelector from '@/hud/componentes/HudSelector.vue'
import { useEntidad } from '@/stores/entidad'
import IVolver from '~icons/tabler/arrow-left'
import IMas from '~icons/tabler/plus'
import { detalleReunion, listarReuniones } from '../api'
import AnexosReunion from '../componentes/AnexosReunion.vue'
import OrdenDelDia from '../componentes/OrdenDelDia.vue'
import PasosReunion from '../componentes/PasosReunion.vue'
import ResumenReunion from '../componentes/ResumenReunion.vue'
import { ESTADO_ACTA, ESTADO_REUNION, GRUPO_REUNION, type GrupoDeReunion, grupoReunion } from '../reglas'

const route = useRoute()
const entidad = useEntidad()
const id = computed(() => entidad.activa?.entidad_id ?? '')
const zona = computed(() => entidad.zonaHoraria)
const reunionId = computed(() => (typeof route.params.id === 'string' ? route.params.id : ''))
const ruta = (accion: string, r = '') => ({ name: 'modulo', params: { ...route.params, accion, id: r }, query: {} })
const puede = (p: Parameters<typeof entidad.tienePermiso>[0]) => entidad.tienePermiso(p)

// Lista
const filtroEstado = ref<EstadoReunion | ''>('')
const filtros = computed(() => ({ estado: filtroEstado.value || undefined }))
const opcionesEstado = (Object.keys(ESTADO_REUNION) as EstadoReunion[]).map((valor) => ({ valor, etiqueta: ESTADO_REUNION[valor].texto }))
const listado = useListado((despues, f: { estado?: EstadoReunion }) => listarReuniones(id.value, despues, f), { filtros, retardo: 0 })
const grupos = computed(() =>
  (Object.keys(GRUPO_REUNION) as GrupoDeReunion[])
    .map((g) => ({ id: g, titulo: GRUPO_REUNION[g], filas: listado.filas.value.filter((r) => grupoReunion(r.estado) === g) }))
    .filter((g) => g.filas.length),
)

// Detalle
const estado = ref<'cargando' | 'listo' | 'error'>('cargando')
const error = ref<string | null>(null)
const detalle = ref<DetalleReunion | null>(null)
const resultado = ref<string | null>(null)
const reunion = computed(() => detalle.value?.reunion ?? null)

async function cambiado(mensaje: string) {
  resultado.value = mensaje
  await (reunionId.value ? cargar() : listado.recargar())
}

async function cargar() {
  if (!reunionId.value) return
  try {
    detalle.value = await detalleReunion(id.value, reunionId.value)
    estado.value = 'listo'
  } catch (e) {
    error.value = mensajeDeError(e)
    estado.value = 'error'
  }
}

watch(reunionId, () => {
  estado.value = 'cargando'
  resultado.value = null
  void cargar()
}, { immediate: true })
</script>

<template>
  <section aria-labelledby="titulo-reuniones">
    <template v-if="reunionId">
      <RouterLink
        :to="ruta('reuniones')"
        class="volver"
      >
        <IVolver aria-hidden="true" /> Asambleas
      </RouterLink>
      <HudEstado
        v-if="estado === 'cargando'"
        estado="cargando"
      />
      <HudEstado
        v-else-if="estado === 'error' || !detalle || !reunion"
        estado="error"
        :mensaje="error ?? undefined"
        @reintentar="cargar"
      />
      <template v-else>
        <header class="encabezado">
          <h1 id="titulo-reuniones">
            {{ reunion.titulo }}
          </h1>
          <HudInsignia :tono="ESTADO_REUNION[reunion.estado].tono">
            {{ ESTADO_REUNION[reunion.estado].texto }}
          </HudInsignia>
          <HudInsignia
            v-if="reunion.estado === 'cerrada'"
            :tono="ESTADO_ACTA[reunion.acta_estado].tono"
          >
            Acta: {{ ESTADO_ACTA[reunion.acta_estado].texto.toLowerCase() }}
          </HudInsignia>
        </header>
        <p
          v-if="resultado"
          class="ok"
          role="status"
        >
          {{ resultado }}
        </p>
        <PasosReunion
          :entidad-id="id"
          :reunion="reunion"
          @cambio="cambiado"
        />
        <HudPanel etiqueta="Datos">
          <ResumenReunion :reunion="reunion" />
        </HudPanel>
        <HudPanel etiqueta="Orden del día">
          <OrdenDelDia
            :entidad-id="id"
            :reunion-id="reunion.id"
            :puntos="detalle.puntos"
            :editable="false"
            :reordenable="puede('asambleas.convocar') && ['convocada', 'en_registro'].includes(reunion.estado)"
            @cambio="cargar"
          />
        </HudPanel>
        <HudPanel etiqueta="Anexos">
          <AnexosReunion
            :entidad-id="id"
            :reunion-id="reunion.id"
            :documentos="detalle.documentos"
            :editable="false"
          />
        </HudPanel>
      </template>
    </template>

    <template v-else>
      <header class="encabezado">
        <h1 id="titulo-reuniones">
          Asambleas
        </h1>
        <HudBoton
          v-if="puede('asambleas.convocar')"
          :a="ruta('convocar')"
        >
          <IMas aria-hidden="true" /> Nueva asamblea
        </HudBoton>
      </header>
      <p
        v-if="resultado"
        class="ok"
        role="status"
      >
        {{ resultado }}
      </p>
      <HudSelector
        v-model="filtroEstado"
        etiqueta="Estado"
        vacio="Todas"
        :opciones="opcionesEstado"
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
        v-else-if="listado.estado.value === 'vacio'"
        estado="vacio"
        mensaje="No hay reuniones con ese filtro."
      />
      <template v-else>
        <template
          v-for="g in grupos"
          :key="g.id"
        >
          <h2>{{ g.titulo }}</h2>
          <ul
            class="lista"
            :aria-label="`Asambleas: ${g.titulo.toLowerCase()}`"
          >
            <li
              v-for="r in g.filas"
              :key="r.id"
            >
              <HudInsignia :tono="ESTADO_REUNION[r.estado].tono">
                {{ ESTADO_REUNION[r.estado].texto }}
              </HudInsignia>
              <span class="crece">
                <RouterLink
                  :to="ruta('reuniones', r.id)"
                  class="fila"
                ><strong>{{ r.titulo }}</strong></RouterLink>
                <small>{{ fechaHora(r.fecha_programada, zona) }}</small>
              </span>
              <PasosReunion
                :entidad-id="id"
                :reunion="r"
                @cambio="cambiado"
              />
            </li>
          </ul>
        </template>
        <HudCargarMas
          :hay-mas="listado.hayMas.value"
          :cargando="listado.cargando.value"
          @cargar="listado.cargarMas()"
        />
      </template>
    </template>
  </section>
</template>

<style scoped src="./asambleas.css"></style>
