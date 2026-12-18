<script setup lang="ts">
/**
 * Registro adelantado de quien asistirá a una asamblea (presencial, virtual o mixta; página pública,
 * sin sesión): la persona escribe el inmueble y el código que recibió con la convocatoria, y sus datos. Queda
 * **pendiente** hasta que la mesa lo valide; no recibe ningún mensaje antes. Con el mismo
 * inmueble y código consulta el estado y, ya aprobado, abre su papeleta para entrar y votar. En una
 * presencial no hay papeleta por abrir: la mesa lo aprueba con la persona en la sala y cuenta para el
 * quórum en ese momento.
 */
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { mensajeDeError } from '@/api/errores'
import { autorregistrar, estadoAutorregistro, fichaRegistro } from '@/api/publico'
import type { EstadoRegistroRemoto, FichaRegistro } from '@/api/tipos'
import { useAccion } from '@/composables/useAccion'
import { enlaceSeguro } from '@/formato/directorio'
import { fechaHora } from '@/formato/fechas'
import HudBoton from '@/hud/componentes/HudBoton.vue'
import HudCampo from '@/hud/componentes/HudCampo.vue'
import HudEstado from '@/hud/componentes/HudEstado.vue'
import HudPanel from '@/hud/componentes/HudPanel.vue'
import MarcoPublico from './MarcoPublico.vue'

/** Las copropiedades son de Colombia: la fecha de la asamblea se muestra en su hora. */
const ZONA = 'America/Bogota'

const route = useRoute()
const router = useRouter()
const copropiedad = String(route.params.copropiedadId ?? '')
const reunion = String(route.params.reunionId ?? '')

const ficha = ref<FichaRegistro | null>(null)
const estado = ref<'cargando' | 'listo' | 'error' | 'no_disponible'>('cargando')
const error = ref<string | null>(null)
const video = computed(() => enlaceSeguro(ficha.value?.enlace_video))

const codigoBien = ref('')
const codigo = ref('')
const nombre = ref('')
const documento = ref('')
const telefono = ref('')
const correo = ref('')
const errores = ref<Record<string, string>>({})
const enviado = ref(false)
const presencial = computed(() => ficha.value?.modalidad === 'presencial')
const consultado = ref<EstadoRegistroRemoto | null>(null)

const registrar = useAccion(() =>
  autorregistrar(copropiedad, reunion, {
    codigo_bien: codigoBien.value.trim(),
    codigo: codigo.value.trim(),
    nombre: nombre.value.trim(),
    documento: documento.value.trim(),
    telefono: telefono.value.trim() || null,
    correo: correo.value.trim() || null,
  }),
  { alExito: () => { enviado.value = true } },
)
const consultar = useAccion(() => estadoAutorregistro(copropiedad, reunion, codigoBien.value.trim(), codigo.value.trim()), {
  alExito: (r) => { consultado.value = r },
})

function validar(): boolean {
  const e: Record<string, string> = {}
  if (!codigoBien.value.trim()) e.codigoBien = 'Escriba el código de su inmueble (T1-101).'
  if (!/^\d{4,6}$/.test(codigo.value.trim())) e.codigo = 'El código tiene de 4 a 6 dígitos.'
  if (!nombre.value.trim()) e.nombre = 'Escriba su nombre completo.'
  if (!/^[A-Za-z0-9.\- ]{3,24}$/.test(documento.value.trim())) e.documento = 'Escriba su documento de identidad.'
  if (!telefono.value.trim() && !correo.value.trim()) e.contacto = 'Escriba su celular o su correo.'
  else if (correo.value.trim() && !/^\S+@\S+\.\S+$/.test(correo.value.trim())) e.contacto = 'El correo no parece válido.'
  errores.value = e
  return Object.keys(e).length === 0
}

async function enviar() {
  consultado.value = null
  if (validar()) await registrar.ejecutar()
}

async function ver() {
  const e: Record<string, string> = {}
  if (!codigoBien.value.trim()) e.codigoBien = 'Escriba el código de su inmueble (T1-101).'
  if (!/^\d{4,6}$/.test(codigo.value.trim())) e.codigo = 'El código tiene de 4 a 6 dígitos.'
  errores.value = e
  if (Object.keys(e).length) return
  enviado.value = false
  await consultar.ejecutar()
}

/** Abre la papeleta con el token que entrega la consulta (va en el fragmento, nunca en la ruta de la API). */
function abrirPapeleta() {
  const token = consultado.value?.token_papeleta
  if (!token) return
  void router.push({ name: 'papeleta', params: { copropiedadId: copropiedad }, hash: `#t=${encodeURIComponent(token)}` })
}

async function cargar() {
  estado.value = 'cargando'
  try {
    ficha.value = await fichaRegistro(copropiedad, reunion)
    estado.value = 'listo'
  } catch (e) {
    error.value = mensajeDeError(e)
    estado.value = (e as { estado?: number }).estado === 404 ? 'no_disponible' : 'error'
  }
}

onMounted(cargar)
</script>

<template>
  <MarcoPublico
    titulo="Registro para la asamblea"
    :subtitulo="ficha?.copropiedad"
  >
    <HudEstado
      v-if="estado === 'cargando'"
      estado="cargando"
    />
    <HudEstado
      v-else-if="estado === 'error'"
      estado="error"
      :mensaje="error ?? undefined"
      @reintentar="cargar"
    />
    <HudPanel
      v-else-if="estado === 'no_disponible'"
      etiqueta="Registro no disponible"
    >
      <p role="alert">
        Esta asamblea no recibe registros por esta página (es una consulta por escrito o aún no se convoca). Si cree que es un error,
        consulte con la administración de su conjunto.
      </p>
    </HudPanel>
    <template v-else-if="ficha">
      <HudPanel etiqueta="Asamblea">
        <p class="titulo">
          {{ ficha.titulo }}
        </p>
        <p>{{ fechaHora(ficha.fecha_programada, ZONA) }}</p>
        <p v-if="ficha.lugar">
          {{ ficha.lugar }}
        </p>
        <a
          v-if="video"
          :href="video"
          target="_blank"
          rel="noopener noreferrer"
        >Enlace de la videollamada<span class="solo-lector"> (se abre en otra pestaña)</span></a>
      </HudPanel>

      <HudPanel
        v-if="!ficha.acepta_registro"
        etiqueta="Registro cerrado"
      >
        <p role="status">
          Esta asamblea ya no recibe registros.
        </p>
      </HudPanel>

      <form
        v-else-if="!enviado"
        class="formulario"
        novalidate
        aria-label="Registro de asistente"
        @submit.prevent="enviar"
      >
        <p class="texto-2">
          Escriba el inmueble y el código que recibió con la convocatoria (el código es personal: no lo comparta). La mesa
          validará su registro; hasta entonces no recibirá mensajes.
        </p>
        <p
          v-if="presencial"
          class="texto-2"
        >
          Esta asamblea es presencial: el día de la reunión preséntese en la mesa de registro. Solo cuenta para el quórum cuando la mesa
          aprueba su ingreso.
        </p>
        <HudCampo
          v-model="codigoBien"
          etiqueta="Código del inmueble"
          autocompletar="off"
          :error="errores.codigoBien"
          ayuda="Como figura en la convocatoria, por ejemplo T1-101."
        />
        <HudCampo
          v-model="codigo"
          etiqueta="Código de registro"
          autocompletar="off"
          modo-entrada="numeric"
          :maximo="6"
          :error="errores.codigo"
        />
        <HudCampo
          v-model="nombre"
          etiqueta="Su nombre completo"
          autocompletar="name"
          :error="errores.nombre"
        />
        <HudCampo
          v-model="documento"
          etiqueta="Su documento de identidad"
          autocompletar="off"
          :error="errores.documento"
        />
        <HudCampo
          v-model="telefono"
          etiqueta="Celular (WhatsApp)"
          autocompletar="tel"
          modo-entrada="numeric"
          ayuda="Allí le llegará la confirmación cuando la mesa abra el registro."
        />
        <HudCampo
          v-model="correo"
          etiqueta="Correo"
          autocompletar="email"
          modo-entrada="email"
          :error="errores.contacto"
          ayuda="Escriba al menos el celular o el correo."
        />
        <p
          v-if="registrar.error.value"
          class="error"
          role="alert"
        >
          {{ registrar.error.value }}
        </p>
        <HudBoton
          tipo="submit"
          bloque
          :cargando="registrar.cargando.value"
          :deshabilitado="registrar.segundosEspera.value > 0"
        >
          {{ registrar.segundosEspera.value > 0 ? `Espere ${registrar.segundosEspera.value} s` : 'Enviar mi registro' }}
        </HudBoton>
        <HudBoton
          variante="fantasma"
          bloque
          :cargando="consultar.cargando.value"
          @click="ver"
        >
          Ya me registré: consultar mi estado
        </HudBoton>
      </form>

      <HudPanel
        v-if="enviado"
        etiqueta="Registro recibido"
        resaltado
      >
        <p
          class="ok"
          role="status"
        >
          Recibimos su registro. Queda pendiente de la validación de la mesa.
        </p>
        <p>
          {{ presencial ? 'Preséntese en la mesa de registro el día de la asamblea: la mesa aprueba su ingreso y desde ese momento cuenta para el quórum.' : 'Cuando se inicie la asamblea le llegará la confirmación.' }}
          También puede volver a esta página y consultar su estado con el
          código del inmueble y su código de registro.
        </p>
        <HudBoton
          variante="secundario"
          :cargando="consultar.cargando.value"
          @click="ver"
        >
          Consultar mi estado
        </HudBoton>
      </HudPanel>

      <HudPanel
        v-if="consultado"
        etiqueta="Estado de su registro"
        :resaltado="consultado.estado === 'aprobado'"
      >
        <p
          v-if="consultado.estado === 'pendiente'"
          role="status"
        >
          Su registro sigue pendiente de la validación de la mesa.
        </p>
        <template v-else-if="consultado.estado === 'aprobado'">
          <p
            class="ok"
            role="status"
          >
            {{ presencial ? 'La mesa aprobó su ingreso: ya figura presente en la asamblea.' : 'La mesa aprobó su registro.' }}
          </p>
          <HudBoton
            v-if="consultado.token_papeleta && !presencial"
            bloque
            @click="abrirPapeleta"
          >
            Entrar a mi papeleta
          </HudBoton>
        </template>
        <template v-else>
          <p
            class="error"
            role="status"
          >
            La mesa rechazó su registro{{ consultado.motivo ? `: ${consultado.motivo}` : '' }}.
          </p>
          <p>Puede volver a registrarse con los datos correctos o acercarse a la mesa.</p>
        </template>
      </HudPanel>
      <p
        v-if="consultar.error.value"
        class="error"
        role="alert"
      >
        {{ consultar.error.value }}
      </p>
    </template>
  </MarcoPublico>
</template>

<style scoped>
.titulo {
  margin: 0;
  font-size: 19px;
  font-weight: 600;
}

.formulario {
  display: grid;
  gap: 12px;
}

.ok {
  margin: 0;
  font-weight: 600;
}

.error {
  margin: 0;
  color: var(--magenta);
}
</style>
