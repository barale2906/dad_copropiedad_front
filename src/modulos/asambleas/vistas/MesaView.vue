<script setup lang="ts">
/**
 * Mesa de registro (tableta): el quórum del momento (y dejarlo para el acta), buscar en el
 * padrón y registrar en un toque, apoderados con su soporte, salidas y reingresos, rótulos
 * Code 128 y poderes por revisar. Sin `:id` lista las
 * reuniones con el registro abierto.
 */
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { enlacePublico } from '@/api/enlaces'
import { mensajeDeError } from '@/api/errores'
import type { Asistente, DetalleReunion, RegistroAsistente, TableroReunion } from '@/api/tipos'
import { useAccion } from '@/composables/useAccion'
import { useListado } from '@/composables/useListado'
import { useRefresco } from '@/composables/useRefresco'
import { fechaHora } from '@/formato/fechas'
import HudBoton from '@/hud/componentes/HudBoton.vue'
import HudEstado from '@/hud/componentes/HudEstado.vue'
import HudInsignia from '@/hud/componentes/HudInsignia.vue'
import HudPanel from '@/hud/componentes/HudPanel.vue'
import MedidorQuorum from '@/hud/componentes/MedidorQuorum.vue'
import QrCompartir from '@/hud/componentes/QrCompartir.vue'
import { useEntidad } from '@/stores/entidad'
import { usePreferencias } from '@/stores/preferencias'
import IImprimir from '~icons/tabler/printer'
import { asistentes, detalleReunion, fotoQuorum, listarReuniones, tablero, transicionReunion } from '../api'
import BuscadorMesa from '../componentes/BuscadorMesa.vue'
import ImprimirRotulos from '../componentes/ImprimirRotulos.vue'
import ListaAsistentes from '../componentes/ListaAsistentes.vue'
import PoderesPendientes from '../componentes/PoderesPendientes.vue'
import RegistrosPorValidar from '../componentes/RegistrosPorValidar.vue'
import { ESTADO_REUNION, mesaAbierta, umbralQuorum } from '../reglas'

const route = useRoute()
const entidad = useEntidad()
const prefs = usePreferencias()
const id = computed(() => entidad.activa?.entidad_id ?? '')
const zona = computed(() => entidad.zonaHoraria)
const reunionId = computed(() => (typeof route.params.id === 'string' ? route.params.id : ''))
const ruta = (accion: string, r = '') => ({ name: 'modulo', params: { ...route.params, accion, id: r }, query: {} })

// Sin reunión elegida: las que tienen la mesa abierta.
const abiertas = useListado(async (despues) => {
  const p = await listarReuniones(id.value, despues)
  return { ...p, datos: p.datos.filter((r) => mesaAbierta(r.estado)) }
}, { inmediato: !reunionId.value })

const estado = ref<'cargando' | 'listo' | 'error'>('cargando')
const error = ref<string | null>(null)
const detalle = ref<DetalleReunion | null>(null)
const lista = ref<Asistente[]>([])
const resultado = ref<string | null>(null)
const avisos = ref<string[]>([])
/**
 * Enlace personal de la papeleta del último registrado: el backend lo entrega una sola vez. Es opcional
 * (interruptor «Mostrar la papeleta», apagado por omisión: en el registro, el momento más crítico, es
 * ruido si no se usa). Encendido, se muestra en un panel junto al registro (a la derecha en pantalla
 * grande, debajo en la pequeña), sin modal; se reemplaza con el siguiente registro o se oculta con «Listo».
 */
const papeleta = ref<{ nombre: string; enlace: string } | null>(null)
// Apagar el interruptor oculta la papeleta que estuviera a la vista.
watch(() => prefs.papeletaEnMesa, (v) => { if (!v) papeleta.value = null })
const poderesRef = ref<InstanceType<typeof PoderesPendientes> | null>(null)
const listaRef = ref<InstanceType<typeof ListaAsistentes> | null>(null)
const buscadorRef = ref<InstanceType<typeof BuscadorMesa> | null>(null)
const registrosRef = ref<InstanceType<typeof RegistrosPorValidar> | null>(null)
const errorAprobar = ref<string | null>(null)
/** Toda asamblea con registro (no la consulta por escrito) recibe registros adelantados con código. */
const conRegistroAdelantado = computed(() => reunion.value?.modalidad !== undefined && reunion.value.modalidad !== 'escrita')
const reunion = computed(() => detalle.value?.reunion ?? null)
const codigos = computed(() => Object.fromEntries(lista.value.flatMap((a) => a.bienes.map((b) => [b.bien_privado_id, b.codigo]))))

// Quórum: el backend lo calcula; la foto lo deja para el acta.
const quorum = ref<TableroReunion | null>(null)
const registrarQuorum = useAccion(() => fotoQuorum(id.value, reunionId.value))

async function recargarQuorum() {
  quorum.value = await tablero(id.value, reunionId.value).catch(() => quorum.value)
}

async function dejarEnElActa() {
  const r = await registrarQuorum.ejecutar()
  if (r.ok) resultado.value = `Quórum registrado para el acta: ${r.valor.porcentaje_coeficiente} % del coeficiente.`
}

const imprimiendo = ref(false)

// Cierre del registro: lo ordena quien preside; cerrado, solo entra quien la mesa autoriza como tardío.
const cerrado = computed(() => !!reunion.value?.registro_cerrado_en)
const puedeConducir = computed(() => entidad.tienePermiso('asambleas.conducir'))
const tardio = ref(false)
const cerrarRegistro = useAccion(() => transicionReunion(id.value, reunionId.value, 'cerrar_registro'))
const reabrirRegistro = useAccion(() => transicionReunion(id.value, reunionId.value, 'reabrir_registro'))

async function cambiarRegistro(cerrar: boolean) {
  const r = await (cerrar ? cerrarRegistro : reabrirRegistro).ejecutar()
  if (!r.ok) return
  tardio.value = false
  resultado.value = cerrar ? 'Registro cerrado: solo entra quien usted autorice como tardío.' : 'Registro reabierto.'
  avisos.value = []
  await cargar()
}

async function registrado(r: RegistroAsistente) {
  resultado.value = `${r.asistente.nombre} registrado con ${r.asistente.bienes.length} bien(es).`
  avisos.value = r.avisos
  papeleta.value = null
  if (r.token_papeleta && prefs.papeletaEnMesa) {
    papeleta.value = { nombre: r.asistente.nombre, enlace: enlacePublico('papeleta', id.value, r.token_papeleta) }
  }
  await Promise.all([recargarAsistentes(), poderesRef.value?.cargar()])
  await volverAlCampo()
}

/** Tras cada registro el cursor vuelve al campo de búsqueda: la mesa sigue con la siguiente persona. */
async function volverAlCampo() {
  await nextTick()
  buscadorRef.value?.enfocar()
}

async function cambio(texto: string) {
  resultado.value = texto
  avisos.value = []
  errorAprobar.value = null
  await Promise.all([recargarAsistentes(), poderesRef.value?.cargar()])
  buscadorRef.value?.repetir()
  await volverAlCampo()
}

async function recargarAsistentes() {
  void recargarQuorum()
  try {
    lista.value = await asistentes(id.value, reunionId.value)
  } catch (e) {
    error.value = mensajeDeError(e)
  }
}

async function cargar() {
  if (!reunionId.value) return
  try {
    const [d, a] = await Promise.all([detalleReunion(id.value, reunionId.value), asistentes(id.value, reunionId.value)])
    detalle.value = d
    lista.value = a
    estado.value = 'listo'
    await recargarQuorum()
  } catch (e) {
    error.value = mensajeDeError(e)
    estado.value = 'error'
  }
}

// Varias mesas registran a la vez: la lista se refresca sola.
useRefresco(() => (reunionId.value && estado.value === 'listo' ? recargarAsistentes() : undefined), { cada: 20_000 })
watch(reunionId, () => {
  quorum.value = null
  estado.value = 'cargando'
  resultado.value = null
  void cargar()
}, { immediate: true })
</script>

<template>
  <section aria-labelledby="titulo-mesa">
    <template v-if="reunionId">
      <HudEstado
        v-if="estado === 'cargando'"
        estado="cargando"
      />
      <HudEstado
        v-else-if="estado === 'error' || !reunion"
        estado="error"
        :mensaje="error ?? undefined"
        @reintentar="cargar"
      />
      <template v-else>
        <header class="encabezado">
          <div>
            <small>Mesa de registro</small>
            <h1 id="titulo-mesa">
              {{ reunion.titulo }}
            </h1>
          </div>
          <div class="botones">
            <HudInsignia :tono="ESTADO_REUNION[reunion.estado].tono">
              {{ ESTADO_REUNION[reunion.estado].texto }}
            </HudInsignia>
            <HudBoton
              variante="secundario"
              @click="imprimiendo = true"
            >
              <IImprimir aria-hidden="true" /> Imprimir rótulos
            </HudBoton>
          </div>
        </header>
        <p
          v-if="!mesaAbierta(reunion.estado)"
          class="aviso"
        >
          El registro no está abierto: se abre con «Iniciar la asamblea» en el listado.
        </p>
        <section
          v-if="mesaAbierta(reunion.estado)"
          class="aviso"
          aria-label="Cierre del registro"
        >
          <template v-if="cerrado">
            <p>
              <HudInsignia tono="aviso">
                Registro cerrado
              </HudInsignia>
              Desde {{ fechaHora(reunion.registro_cerrado_en ?? '', zona) }}. Nadie nuevo entra al quórum sin la autorización de quien preside.
            </p>
            <template v-if="puedeConducir">
              <label class="casilla">
                <input
                  v-model="tardio"
                  type="checkbox"
                > Autorizar el ingreso tardío de las próximas personas que registre (quedará a mi nombre)
              </label>
              <HudBoton
                variante="secundario"
                :cargando="reabrirRegistro.cargando.value"
                @click="cambiarRegistro(false)"
              >
                Reabrir el registro
              </HudBoton>
            </template>
            <p v-else>
              Pídale a quien preside que autorice el ingreso tardío o reabra el registro.
            </p>
          </template>
          <HudBoton
            v-else-if="puedeConducir"
            variante="fantasma"
            :cargando="cerrarRegistro.cargando.value"
            @click="cambiarRegistro(true)"
          >
            Cerrar el registro
          </HudBoton>
          <p
            v-if="cerrarRegistro.error.value || reabrirRegistro.error.value"
            class="error"
            role="alert"
          >
            {{ cerrarRegistro.error.value ?? reabrirRegistro.error.value }}
          </p>
        </section>
        <p
          v-if="resultado"
          class="ok"
          role="status"
        >
          {{ resultado }}
        </p>
        <ul
          v-if="avisos.length"
          class="lista"
          aria-label="Avisos del registro"
        >
          <li
            v-for="(a, i) in avisos"
            :key="i"
            class="urgente"
          >
            {{ a }}
          </li>
        </ul>

        <HudPanel
          v-if="quorum && mesaAbierta(reunion.estado)"
          etiqueta="Quórum"
          :resaltado="quorum.hay_quorum"
        >
          <MedidorQuorum
            :porcentaje-coeficiente="quorum.quorum.porcentaje_coeficiente"
            :unidades-presentes="quorum.quorum.unidades_presentes"
            :unidades-total="quorum.quorum.unidades_total"
            :asistentes="quorum.quorum.asistentes"
            :hay-quorum="quorum.hay_quorum"
            :umbral="umbralQuorum(reunion.convocatoria)"
          />
          <p
            v-if="registrarQuorum.error.value"
            class="error"
            role="alert"
          >
            {{ registrarQuorum.error.value }}
          </p>
          <div class="botones">
            <HudBoton
              v-if="entidad.tienePermiso('asambleas.conducir')"
              variante="secundario"
              :cargando="registrarQuorum.cargando.value"
              @click="dejarEnElActa"
            >
              Registrar el quórum para el acta
            </HudBoton>
            <HudBoton
              variante="fantasma"
              :a="ruta('en-vivo', reunion.id)"
            >
              Ir al tablero en vivo
            </HudBoton>
          </div>
        </HudPanel>

        <div
          v-if="mesaAbierta(reunion.estado)"
          class="registro-fila"
          :class="{ conPapeleta: !!papeleta && prefs.papeletaEnMesa }"
        >
          <HudPanel
            etiqueta="Registrar"
            resaltado
          >
            <BuscadorMesa
              ref="buscadorRef"
              :entidad-id="id"
              :reunion-id="reunion.id"
              :modalidad="reunion.modalidad"
              :exige-soporte="reunion.configuracion.exigir_soporte_poder ?? false"
              :autorizar-tardio="cerrado && tardio"
              @registrado="registrado"
              @agregar-inmueble="(a) => listaRef?.abrirAgregar(a)"
              @aprobar-pendiente="(a, enSala) => registrosRef?.aprobarPorId(a, enSala)"
              @corregir-pendiente="(a) => registrosRef?.corregirPorId(a)"
            />
            <p
              v-if="errorAprobar"
              class="error"
              role="alert"
            >
              {{ errorAprobar }}
            </p>
            <label class="casilla">
              <input
                v-model="prefs.papeletaEnMesa"
                type="checkbox"
              >
              Mostrar la papeleta (QR) del asistente al registrarlo
            </label>
          </HudPanel>
          <section
            v-if="papeleta && prefs.papeletaEnMesa"
            class="papeleta-lateral"
            :aria-label="`Papeleta de ${papeleta.nombre}`"
          >
            <h2>Papeleta de {{ papeleta.nombre }}</h2>
            <p class="aviso">
              Este enlace se entrega <strong>una sola vez</strong>: compártalo ahora con el asistente para que vote desde su celular.
            </p>
            <QrCompartir
              :texto="papeleta.enlace"
              :mensaje="`Su papeleta para votar en la asamblea, ${papeleta.nombre}:`"
              nombre-archivo="papeleta.png"
              :descripcion="`Código QR de la papeleta de ${papeleta.nombre}`"
            />
            <HudBoton
              variante="fantasma"
              @click="papeleta = null; volverAlCampo()"
            >
              Listo
            </HudBoton>
          </section>
        </div>
        <HudPanel etiqueta="Asistentes">
          <ListaAsistentes
            ref="listaRef"
            :entidad-id="id"
            :reunion-id="reunion.id"
            :asistentes="lista"
            :exige-soporte="reunion.configuracion.exigir_soporte_poder ?? false"
            :autorizar-tardio="cerrado && tardio"
            @cambio="cambio"
          />
        </HudPanel>
        <HudPanel
          v-if="conRegistroAdelantado && entidad.tienePermiso('asambleas.registrar')"
          etiqueta="Registros por validar (asistentes remotos)"
          :resaltado="true"
        >
          <RegistrosPorValidar
            ref="registrosRef"
            :entidad-id="id"
            :reunion-id="reunion.id"
            :modalidad="reunion.modalidad"
            :exige-soporte="reunion.configuracion.exigir_soporte_poder ?? false"
            :registro-abierto="mesaAbierta(reunion.estado)"
            :autorizar-tardio="cerrado && tardio"
            @cambio="cambio"
            @fallo="(t) => (errorAprobar = t)"
          />
        </HudPanel>
        <HudPanel etiqueta="Poderes">
          <PoderesPendientes
            ref="poderesRef"
            :entidad-id="id"
            :reunion-id="reunion.id"
            :codigos="codigos"
            @cambio="cambio"
          />
        </HudPanel>

        <ImprimirRotulos
          v-model:abierto="imprimiendo"
          :entidad-id="id"
          :reunion-id="reunion.id"
        />
      </template>
    </template>

    <template v-else>
      <h1 id="titulo-mesa">
        Mesa de registro
      </h1>
      <HudEstado
        v-if="abiertas.estado.value === 'cargando'"
        estado="cargando"
      />
      <HudEstado
        v-else-if="abiertas.estado.value === 'error'"
        estado="error"
        :mensaje="abiertas.error.value ?? undefined"
        @reintentar="abiertas.recargar()"
      />
      <HudEstado
        v-else-if="abiertas.filas.value.length === 0"
        estado="vacio"
        mensaje="No hay asambleas con el registro abierto."
      />
      <ul
        v-else
        class="lista"
        aria-label="Asambleas con el registro abierto"
      >
        <li
          v-for="r in abiertas.filas.value"
          :key="r.id"
        >
          <HudInsignia :tono="ESTADO_REUNION[r.estado].tono">
            {{ ESTADO_REUNION[r.estado].texto }}
          </HudInsignia>
          <span class="crece">
            <RouterLink
              :to="ruta('registro', r.id)"
              class="fila"
            ><strong>{{ r.titulo }}</strong></RouterLink>
            <small>{{ fechaHora(r.fecha_programada, zona) }}</small>
          </span>
        </li>
      </ul>
    </template>
  </section>
</template>

<style scoped src="./asambleas.css"></style>
<style scoped>
.lista :deep(.hud-boton) {
  min-height: 48px;
}

/* El registro y, cuando hay, la papeleta recién entregada: lado a lado en pantalla grande, apilados en la pequeña. */
.registro-fila {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}

.registro-fila > * {
  min-width: 0;
}

.papeleta-lateral h2 {
  margin: 0;
  font-size: 18px;
}

@media (min-width: 1100px) {
  .registro-fila.conPapeleta {
    grid-template-columns: minmax(0, 1fr) minmax(300px, 380px);
  }
}
</style>
