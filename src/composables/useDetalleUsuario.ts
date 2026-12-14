import { reactive } from 'vue'
import { mensajeDeError } from '@/api/errores'
import type { CambiosUsuario, Rol, Usuario } from '@/api/tipos'
import {
  asignacionesDe,
  consultarUsuario,
  type DestinoUsuarios,
  editarUsuario,
  quitarAsignacion,
  reenviarCodigo,
} from '@/api/usuarios'
import { asignacionesVigentes, type EstadoDetalleUsuario } from '@/formato/usuarios'
import { useCuenta } from '@/stores/cuenta'
import { useAccion } from './useAccion'

/**
 * Lógica del detalle de un usuario (editar sus datos, sus roles vigentes, quitar uno, reenviar el
 * código) para
 * `<DetalleUsuario>`, por la ruta de la entidad o la de la plataforma (`destino`).
 *
 * ```ts
 * const detalle = useDetalleUsuario(() => entidadId.value, () => roles.value, () => usuarios.recargar())
 * detalle.abrir(usuario)  // y <DetalleUsuario :detalle="detalle" …>
 * ```
 */
export function useDetalleUsuario(
  destino: () => DestinoUsuarios,
  roles: () => Rol[],
  alCambio: () => void,
  /** Por dónde se editan los datos, si no es `destino` (la plataforma puede cambiar más). */
  destinoEdicion: () => DestinoUsuarios = destino,
) {
  let usuario: Usuario | null = null
  const cuenta = useCuenta()

  const quitar = useAccion((_clave, id: string) => quitarAsignacion(destino(), id))
  const reenviar = useAccion(() => reenviarCodigo(destino(), usuario?.cuenta_id ?? ''))
  const guardar = useAccion((_clave, cambios: CambiosUsuario) => editarUsuario(destinoEdicion(), usuario?.cuenta_id ?? '', cambios))

  const estado = reactive({
    estado: 'cargando' as EstadoDetalleUsuario['estado'],
    error: null as string | null,
    asignaciones: [] as EstadoDetalleUsuario['asignaciones'],
    codigoEnviado: false,
    quitando: quitar.cargando,
    errorQuitar: quitar.error,
    reenviando: reenviar.cargando,
    errorReenviar: reenviar.error,
    edicion: { paso: 'cerrada' } as EstadoDetalleUsuario['edicion'],
    guardado: null as EstadoDetalleUsuario['guardado'],
    guardando: guardar.cargando,
    errorEdicion: null as string | null,
    async editar() {
      if (!usuario) return
      guardar.reiniciar()
      estado.errorEdicion = null
      estado.edicion = { paso: 'cargando' }
      try {
        estado.edicion = { paso: 'formulario', datos: await consultarUsuario(destinoEdicion(), usuario.cuenta_id) }
      } catch (e) {
        estado.edicion = { paso: 'cerrada' }
        estado.errorEdicion = mensajeDeError(e)
      }
    },
    cancelarEdicion() {
      estado.edicion = { paso: 'cerrada' }
      estado.errorEdicion = null
    },
    async guardar(cambios: CambiosUsuario) {
      estado.errorEdicion = null
      const r = await guardar.ejecutar(cambios)
      if (!r.ok) {
        estado.errorEdicion = guardar.error.value
        return
      }
      estado.guardado = r.valor
      estado.edicion = { paso: 'cerrada' }
      // Si se editó a sí mismo, la barra superior debe mostrar el nombre nuevo.
      if (r.valor.cuenta_id === cuenta.id) await cuenta.cargar()
      alCambio()
    },
    cargar,
    async quitar(id: string) {
      const r = await quitar.ejecutar(id)
      if (!r.ok) return false
      alCambio()
      await cargar()
      return true
    },
    async reenviar() {
      if ((await reenviar.ejecutar()).ok) estado.codigoEnviado = true
    },
  })

  async function cargar() {
    if (!usuario) return
    estado.estado = 'cargando'
    try {
      estado.asignaciones = asignacionesVigentes(await asignacionesDe(destino(), usuario.cuenta_id), roles())
      estado.estado = 'listo'
    } catch (e) {
      estado.error = mensajeDeError(e)
      estado.estado = 'error'
    }
  }

  /** Prepara el detalle de otro usuario (al abrir el diálogo). */
  function abrir(u: Usuario) {
    usuario = u
    estado.codigoEnviado = false
    estado.guardado = null
    estado.cancelarEdicion()
    quitar.reiniciar()
    reenviar.reiniciar()
    void cargar()
  }

  const detalle: EstadoDetalleUsuario & { abrir: (u: Usuario) => void } = Object.assign(estado, { abrir })
  return detalle
}
