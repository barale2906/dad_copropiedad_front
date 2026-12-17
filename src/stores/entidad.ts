import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api, exigir } from '@/api/cliente'
import type { Capacidades, EntidadDeLaCuenta, FichaEntidad, Modulo, Permiso } from '@/api/tipos'
import { useSesion } from './sesion'

const CLAVE_ULTIMA = 'dad.entidad.ultima'

/**
 * Zona horaria antes de entrar a una entidad (las capacidades ya la traen para cualquier cuenta).
 * Hoy todas las entidades operan en Colombia.
 */
export const ZONA_HORARIA_PREDETERMINADA = 'America/Bogota'

/** Entidad activa (PH o empresa) y lo que la cuenta puede hacer en ella. */
export const useEntidad = defineStore('entidad', () => {
  const activa = ref<EntidadDeLaCuenta | null>(null)
  const capacidades = ref<Capacidades | null>(null)
  const ficha = ref<FichaEntidad | null>(null)

  const modulos = computed(() => new Set<Modulo>(capacidades.value?.modulos ?? []))
  const permisos = computed(() => new Set<Permiso>(capacidades.value?.permisos ?? []))
  const esPH = computed(
    () => (capacidades.value?.tipo ?? activa.value?.tipo) === 'propiedad_horizontal',
  )
  /** La empresa principal: la entidad desde la que se opera la plataforma. */
  const esPlataforma = computed(() => (capacidades.value?.tipo ?? activa.value?.tipo) === 'plataforma')
  /** Acceso de soporte de la plataforma: la entidad se ve en solo lectura (plan 15). */
  const modoSoporte = computed(() => capacidades.value?.modo_soporte ?? false)
  /**
   * Suspendida por la plataforma (p. ej. por mora): los permisos ya llegan recortados a lecturas,
   * portería y atención a titulares; un 403 `sin_permiso` se debe a la suspensión.
   */
  const suspendida = computed(
    () => (capacidades.value?.entidad_suspendida ?? false) || activa.value?.estado === 'suspendida',
  )
  /**
   * La cuenta solo tiene vínculo con bienes (propietario o residente), sin roles de
   * administración: en móvil entra a «Mi hogar» en lugar de la maqueta.
   */
  const soloVinculo = computed(() => {
    const roles = activa.value?.roles ?? []
    return roles.length > 0 && roles.every((r) => r === 'propietario' || r === 'residente')
  })
  /**
   * Zona IANA en que se muestran las fechas de la entidad (nunca la del navegador). Llega en las
   * capacidades; la ficha manda solo si se acaba de editar (las capacidades no se vuelven a pedir).
   */
  const zonaHoraria = computed(
    () => ficha.value?.zona_horaria ?? capacidades.value?.zona_horaria ?? ZONA_HORARIA_PREDETERMINADA,
  )

  function tieneModulo(m: Modulo): boolean {
    return modulos.value.has(m)
  }

  function tienePermiso(p: Permiso): boolean {
    return permisos.value.has(p)
  }

  /** Rol de la cuenta en la entidad (p. ej. los derivados `propietario` y `residente`). */
  function tieneRol(rol: string): boolean {
    return activa.value?.roles.includes(rol) ?? false
  }

  /**
   * Entra a la entidad: pide sus capacidades (permisos efectivos, módulos contratados y zona
   * horaria) y, si la cuenta puede verla, su ficha. Sin ficha se entra igual.
   */
  async function entrar(entidadId: string): Promise<void> {
    if (activa.value?.entidad_id === entidadId && capacidades.value) return
    let e = useSesion().entidades.find((x) => x.entidad_id === entidadId)
    const cap = await exigir(
      api().GET('/api/v1/entidades/{entidad_id}/capacidades', {
        params: { path: { entidad_id: entidadId } },
      }),
    ).catch(() => {
      throw new Error('La cuenta no tiene acceso a esa entidad')
    })
    e ??= await ajena(entidadId, cap)
    activa.value = e
    capacidades.value = cap
    ficha.value = await cargarFicha(entidadId, cap)
    try {
      localStorage.setItem(CLAVE_ULTIMA, entidadId)
    } catch {
      /* sin almacenamiento */
    }
  }

  /**
   * Entidad sin roles de la cuenta que aun así puede abrir: el superusuario o quien tiene un
   * acceso de soporte vigente. Se toma de la consola de la plataforma (también tras recargar).
   */
  async function ajena(entidadId: string, cap: Capacidades): Promise<EntidadDeLaCuenta> {
    const c = await exigir(
      api().GET('/api/v1/plataforma/entidades/{entidad_id}', { params: { path: { entidad_id: entidadId } } }),
    )
    const e = { entidad_id: c.id, nombre: c.nombre, nit: c.nit ?? null, tipo: c.tipo, estado: c.estado, roles: [] }
    if (cap.modo_soporte) useSesion().agregarSoporte(e)
    else useSesion().agregarEntidad(e)
    return useSesion().entidades.find((x) => x.entidad_id === entidadId)!
  }

  async function cargarFicha(entidadId: string, cap: Capacidades): Promise<FichaEntidad | null> {
    if (!cap.permisos.includes('copropiedad.datos.ver')) return null
    try {
      return await exigir(
        api().GET('/api/v1/entidades/{entidad_id}', { params: { path: { entidad_id: entidadId } } }),
      )
    } catch {
      return null
    }
  }

  /**
   * Vuelve a leer la ficha tras editarla (zona horaria, nombre). El nombre se actualiza también
   * en la lista de entidades de la sesión, que es de donde lo toma la barra superior.
   */
  async function recargarFicha(): Promise<void> {
    const e = activa.value
    if (!e || !capacidades.value) return
    ficha.value = await cargarFicha(e.entidad_id, capacidades.value)
    if (ficha.value) e.nombre = ficha.value.nombre
  }

  /** Tras un 403 `sin_permiso` o `modulo_no_habilitado`: los roles o el contrato cambiaron. */
  async function refrescar(): Promise<void> {
    const id = activa.value?.entidad_id
    capacidades.value = null
    if (id) await entrar(id)
  }

  function salir(): void {
    activa.value = null
    capacidades.value = null
    ficha.value = null
  }

  function ultima(): string | null {
    try {
      return localStorage.getItem(CLAVE_ULTIMA)
    } catch {
      return null
    }
  }

  return {
    activa,
    capacidades,
    ficha,
    esPH,
    esPlataforma,
    modoSoporte,
    suspendida,
    soloVinculo,
    zonaHoraria,
    tieneModulo,
    tienePermiso,
    tieneRol,
    entrar,
    recargarFicha,
    refrescar,
    salir,
    ultima,
  }
})
