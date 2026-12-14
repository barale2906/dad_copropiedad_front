<script setup lang="ts">
/**
 * Primer arranque: crea (o elige) la empresa que opera la plataforma y la designa. La consola se
 * abre desde esa entidad, así que sin este paso el superusuario no tiene dónde crear clientes.
 * La muestra el selector de entidad mientras esa entidad no existe.
 */
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { altaEmpresa, designarPropia } from '@/api/plataforma'
import { useAccion } from '@/composables/useAccion'
import { normalizarNit } from '@/formato/organizaciones'
import HudBoton from '@/hud/componentes/HudBoton.vue'
import HudCampo from '@/hud/componentes/HudCampo.vue'
import HudPanel from '@/hud/componentes/HudPanel.vue'
import HudSelector from '@/hud/componentes/HudSelector.vue'
import { useCuenta } from '@/stores/cuenta'
import { useSesion } from '@/stores/sesion'

const sesion = useSesion()
const cuenta = useCuenta()
const router = useRouter()

/** Empresa ya creada que se va a designar; vacío = crear una nueva. */
const elegida = ref('')
const nombre = ref('')
const nit = ref('')
const intentado = ref(false)

const empresas = computed(() =>
  sesion.entidades
    .filter((e) => e.tipo === 'empresa')
    .map((e) => ({ valor: e.entidad_id, etiqueta: e.nombre })),
)
const errores = computed(() => {
  const e: { nombre?: string; nit?: string } = {}
  if (!intentado.value || elegida.value) return e
  if (nombre.value.trim().length < 3) e.nombre = 'Escriba el nombre (al menos 3 caracteres).'
  if (nit.value.trim() && !normalizarNit(nit.value)) {
    e.nit = 'Escriba el NIT con números y, si lo tiene, el dígito de verificación (900123456-8).'
  }
  return e
})

const configurar = useAccion(async (clave) => {
  let entidadId = elegida.value
  if (!entidadId) {
    const creada = await altaEmpresa(
      {
        nombre: nombre.value.trim(),
        nit: nit.value.trim() ? normalizarNit(nit.value) : null,
        administrador_cuenta_id: cuenta.id,
      },
      clave,
    )
    entidadId = creada.id
    // Si falla la designación, el reintento usa esta empresa y no crea otra.
    elegida.value = entidadId
    await sesion.recargarEntidades()
  }
  await designarPropia(entidadId)
  await sesion.recargarEntidades()
  // Aquí y no por evento: al recargar las entidades este componente ya se está desmontando.
  await router.push({ name: 'maqueta', params: { entidadId } })
})

async function enviar() {
  intentado.value = true
  if (Object.keys(errores.value).length) return
  await configurar.ejecutar()
}
</script>

<template>
  <HudPanel
    class="configurar"
    etiqueta="Primer paso"
  >
    <h2>Empresa que opera la plataforma</h2>
    <p>
      Es su propia empresa. Desde ella se abre el centro de operación, donde se crean las
      copropiedades y las demás empresas.
    </p>

    <form
      novalidate
      @submit.prevent="enviar"
    >
      <HudSelector
        v-if="empresas.length > 0"
        v-model="elegida"
        etiqueta="Empresa"
        vacio="Crear una empresa nueva"
        :opciones="empresas"
      />
      <template v-if="!elegida">
        <HudCampo
          v-model="nombre"
          etiqueta="Nombre de la empresa"
          :error="errores.nombre"
        />
        <HudCampo
          v-model="nit"
          etiqueta="NIT (opcional)"
          modo-entrada="numeric"
          :error="errores.nit"
        />
      </template>
      <p
        v-if="configurar.error.value"
        class="error"
        role="alert"
      >
        {{ configurar.error.value }}
      </p>
      <div>
        <HudBoton
          tipo="submit"
          :cargando="configurar.cargando.value"
        >
          Configurar la plataforma
        </HudBoton>
      </div>
    </form>
  </HudPanel>
</template>

<style scoped src="@/hud/estilos/modulo.css"></style>

<style scoped>
.configurar {
  display: grid;
  gap: 14px;
  max-width: 560px;
  margin: 24px 0;
}

h2,
p {
  margin: 0;
}

p {
  color: var(--texto-2);
}

form {
  display: grid;
  gap: 14px;
}
</style>
