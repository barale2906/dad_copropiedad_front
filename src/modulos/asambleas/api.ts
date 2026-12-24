/** Llamadas del módulo «Asambleas» (`/copropiedades/{id}/asambleas/…`, Ley 675 arts. 37–49). */
import { descargar } from '@/api/archivos'
import { api, exigir, idempotencia } from '@/api/cliente'
import { config } from '@/app/config'
import type {
  AccionPregunta,
  AccionReunion,
  Asistente,
  AutorizacionGuardada,
  AutorizacionRegistro,
  CanalesPregunta,
  CoincidenciaMesa,
  ConfiguracionAsamblea,
  Constancia,
  CorreccionAutorregistro,
  CostoWhatsapp,
  DatosActa,
  DatosSegunda,
  DetalleReunion,
  DetalleVoto,
  DocumentoReunion,
  Elegido,
  EstadoPoder,
  EstadoPunto,
  EstadoReunion,
  FilaAsistencia,
  FilaAutorregistro,
  MotivoSalida,
  NuevaPregunta,
  NuevaReunion,
  NuevoAsistente,
  NuevoVoto,
  PasoActa,
  Poder,
  Pregunta,
  PuntoOrdenDia,
  Quorum,
  RegistroAsistente,
  ResultadoConvocatoria,
  ResultadoMorosos,
  ResultadosPregunta,
  Reunion,
  TableroReunion,
  TipoDocumentoReunion,
  VideoProyeccion,
  Voto,
} from '@/api/tipos'

const ph = (id: string) => ({ path: { copropiedad_id: id } })
const r = (id: string, reunion: string) => ({ path: { copropiedad_id: id, reunion_id: reunion } })
const asis = (id: string, reunion: string, a: string) => ({ path: { copropiedad_id: id, reunion_id: reunion, asistente_id: a } })
const preg = (id: string, reunion: string, p: string) => ({ path: { copropiedad_id: id, reunion_id: reunion, pregunta_id: p } })

// Reuniones ----------------------------------------------------------------------------------

export function listarReuniones(id: string, despues: string | undefined, f: { estado?: EstadoReunion } = {}) {
  return exigir(api().GET('/api/v1/copropiedades/{copropiedad_id}/asambleas', { params: { ...ph(id), query: { estado: f.estado, limite: 30, despues } } }))
}

/** Reuniones cerradas con acta publicada. */
export function crearReunion(id: string, datos: NuevaReunion, clave: string): Promise<Reunion> {
  return exigir(api().POST('/api/v1/copropiedades/{copropiedad_id}/asambleas', { params: ph(id), body: datos, headers: idempotencia(clave) }))
}

export function detalleReunion(id: string, reunion: string): Promise<DetalleReunion> {
  return exigir(api().GET('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}', { params: r(id, reunion) }))
}

/** Edita los datos (solo en borrador) o la configuración (409 si el estado ya no lo permite). */
export function editarReunion(id: string, reunion: string, cambios: { datos?: NuevaReunion; configuracion?: ConfiguracionAsamblea }): Promise<Reunion> {
  return exigir(api().PATCH('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}', { params: r(id, reunion), body: cambios }))
}

/** Abrir, cerrar o reabrir el registro (reabrir exige `autorizacion`), instalar (exige quórum), suspender, reanudar, cerrar o cancelar (con motivo). */
export function transicionReunion(id: string, reunion: string, accion: AccionReunion, motivo?: string, autorizacion?: AutorizacionRegistro): Promise<Reunion> {
  return exigir(
    api().POST('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/transiciones', {
      params: r(id, reunion),
      body: { accion, motivo: motivo?.trim() || null, autorizacion: autorizacion ?? null },
    }),
  )
}

// Orden del día y anexos ---------------------------------------------------------------------

export function crearPunto(id: string, reunion: string, orden: number, titulo: string, descripcion: string | null): Promise<PuntoOrdenDia> {
  return exigir(
    api().POST('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/puntos', { params: r(id, reunion), body: { orden, titulo, descripcion } }),
  )
}

export function editarPunto(id: string, reunion: string, p: Pick<PuntoOrdenDia, 'id' | 'orden' | 'titulo' | 'descripcion'>): Promise<PuntoOrdenDia> {
  return exigir(
    api().PUT('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/puntos/{punto_id}', {
      params: { path: { copropiedad_id: id, reunion_id: reunion, punto_id: p.id } },
      body: { orden: p.orden, titulo: p.titulo, descripcion: p.descripcion ?? null },
    }),
  )
}

export async function borrarPunto(id: string, reunion: string, puntoId: string): Promise<void> {
  await exigir(
    api().DELETE('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/puntos/{punto_id}', {
      params: { path: { copropiedad_id: id, reunion_id: reunion, punto_id: puntoId } },
    }),
  )
}

/** Reordena los puntos pendientes (arrastrar y soltar): `ids` en el orden nuevo; los ya tratados conservan su lugar. */
export function reordenarPuntos(id: string, reunion: string, ids: string[]): Promise<PuntoOrdenDia[]> {
  return exigir(api().PUT('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/puntos/orden', { params: r(id, reunion), body: { ids } }))
}

/** Punto en curso, terminado o aplazado (solo con la reunión instalada). */
export function estadoPunto(id: string, reunion: string, puntoId: string, estado: EstadoPunto): Promise<PuntoOrdenDia> {
  return exigir(
    api().PUT('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/puntos/{punto_id}/estado', {
      params: { path: { copropiedad_id: id, reunion_id: reunion, punto_id: puntoId } },
      body: { estado },
    }),
  )
}

export function anexarDocumento(id: string, reunion: string, archivoId: string, tipo: TipoDocumentoReunion, titulo: string): Promise<DocumentoReunion> {
  return exigir(
    api().POST('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/documentos', {
      params: r(id, reunion),
      body: { archivo_id: archivoId, tipo, titulo },
    }),
  )
}

export async function quitarDocumento(id: string, reunion: string, archivoId: string): Promise<void> {
  await exigir(
    api().DELETE('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/documentos/{archivo_id}', {
      params: { path: { copropiedad_id: id, reunion_id: reunion, archivo_id: archivoId } },
    }),
  )
}

// Videos de la proyección ---------------------------------------------------------------------

/** Videos de la proyección en el orden de reproducción; el de un archivo trae un enlace firmado de una hora. */
export function videosProyeccion(id: string, reunion: string): Promise<VideoProyeccion[]> {
  return exigir(api().GET('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/videos', { params: r(id, reunion) }))
}

/** Sube un video MP4 o WebM (hasta 24 MB) y lo agrega al final de la lista. */
export function subirVideo(id: string, reunion: string, archivo: File, titulo: string): Promise<VideoProyeccion> {
  return exigir(
    api().POST('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/videos', {
      params: { ...r(id, reunion), query: { titulo, nombre: archivo.name } },
      // El contrato describe el cuerpo como bytes; se envía el archivo tal cual.
      body: [],
      bodySerializer: () => archivo,
      headers: { 'Content-Type': 'application/octet-stream' },
    }),
  )
}

/** Agrega un video que está en una URL `http(s)` de la entidad (no un servicio de terceros). */
export function agregarVideoUrl(id: string, reunion: string, titulo: string, url: string): Promise<VideoProyeccion> {
  return exigir(
    api().POST('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/videos/url', { params: r(id, reunion), body: { titulo, url } }),
  )
}

export async function quitarVideo(id: string, reunion: string, videoId: string): Promise<void> {
  await exigir(
    api().DELETE('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/videos/{video_id}', {
      params: { path: { copropiedad_id: id, reunion_id: reunion, video_id: videoId } },
    }),
  )
}

// Convocatoria y morosos ---------------------------------------------------------------------

/** Convoca: **fija el padrón** (cuadro de coeficientes vigente) y envía por los canales elegidos. */
export function convocar(id: string, reunion: string, canales: { whatsapp: boolean; correo: boolean }): Promise<ResultadoConvocatoria> {
  return exigir(api().POST('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/convocatoria', { params: r(id, reunion), body: canales }))
}

export function constancias(id: string, reunion: string): Promise<Constancia[]> {
  return exigir(api().GET('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/convocatoria/constancias', { params: r(id, reunion) }))
}

/** Lo que se propone para la segunda reunión (art. 41), para revisarlo antes de enviarla; no crea nada. */
export async function proponerSegunda(id: string, reunion: string): Promise<DatosSegunda> {
  const r2 = await exigir(api().GET('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/segunda-convocatoria', { params: r(id, reunion) }))
  return r2.propuesta
}

/** Sin quórum en el registro: crea la reunión de segunda convocatoria con la fecha y el lugar revisados y la envía. */
export function segundaConvocatoria(id: string, reunion: string, canales: { whatsapp: boolean; correo: boolean }, datos: DatosSegunda): Promise<ResultadoConvocatoria> {
  return exigir(
    api().POST('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/segunda-convocatoria', { params: r(id, reunion), body: { ...canales, datos } }),
  )
}

/** Marca como morosos los bienes de esos códigos (reemplaza la lista; 409 si ya se instaló). */
export function marcarMorosos(id: string, reunion: string, codigos: string[]): Promise<ResultadoMorosos> {
  return exigir(api().PUT('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/morosos', { params: r(id, reunion), body: { codigos } }))
}

// Quórum y tablero ---------------------------------------------------------------------------

export function quorum(id: string, reunion: string): Promise<Quorum> {
  return exigir(api().GET('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/quorum', { params: r(id, reunion) }))
}

/** Foto del quórum para el acta (queda registrada). */
export function fotoQuorum(id: string, reunion: string): Promise<Quorum> {
  return exigir(api().POST('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/quorum', { params: r(id, reunion) }))
}

/** Tablero: reunión, quórum con `hay_quorum` (lo decide el backend), punto en curso y preguntas. */
export function tablero(id: string, reunion: string): Promise<TableroReunion> {
  return exigir(api().GET('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/tablero', { params: r(id, reunion) }))
}

/**
 * URL del WebSocket del tablero: el origen de `config.json` (o el de la web) con `ws`/`wss`.
 * El token va en el subprotocolo, nunca aquí.
 */
export function urlEnVivo(id: string, reunion: string, origen = config().apiUrl || location.origin): string {
  const base = origen.replace(/\/+$/, '').replace(/^http/, 'ws')
  return `${base}/api/v1/copropiedades/${encodeURIComponent(id)}/asambleas/${encodeURIComponent(reunion)}/en-vivo`
}

// Mesa de registro ---------------------------------------------------------------------------

/** Busca en el padrón por código del bien o documento del representante. */
export function buscarEnMesa(id: string, reunion: string, texto: string): Promise<CoincidenciaMesa[]> {
  return exigir(
    api().GET('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/mesa', { params: { ...r(id, reunion), query: { texto: texto.trim() } } }),
  )
}

export function asistentes(id: string, reunion: string): Promise<Asistente[]> {
  return exigir(api().GET('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/asistentes', { params: r(id, reunion) }))
}

/** Quién autorizó cada reapertura del registro y cada ingreso tardío, lo más reciente primero. */
export function autorizacionesRegistro(id: string, reunion: string): Promise<AutorizacionGuardada[]> {
  return exigir(api().GET('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/autorizaciones-registro', { params: r(id, reunion) }))
}

/** Registra al asistente con sus bienes y poderes (409 si un bien ya está en otro asistente). */
export function registrarAsistente(id: string, reunion: string, datos: NuevoAsistente, clave: string): Promise<RegistroAsistente> {
  return exigir(
    api().POST('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/asistentes', { params: r(id, reunion), body: datos, headers: idempotencia(clave) }),
  )
}

/**
 * Suma un bien con poder a un asistente. Solo con el registro abierto: cerrado responde 409, también a quien preside.
 * `soporteAparte`: el poder se entregó en físico o por WhatsApp; cumple la exigencia de soporte sin adjuntar el archivo.
 */
export function agregarPoder(id: string, reunion: string, asistente: string, bienId: string, soporte: string | null, soporteAparte = false): Promise<Asistente> {
  return exigir(
    api().POST('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/asistentes/{asistente_id}/poderes', {
      params: asis(id, reunion, asistente),
      body: { bien_privado_id: bienId, soporte_archivo_id: soporte, soporte_aparte: soporteAparte && !soporte },
    }),
  )
}

export function salida(id: string, reunion: string, asistente: string, motivo: MotivoSalida, detalle?: string): Promise<Asistente> {
  return exigir(
    api().POST('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/asistentes/{asistente_id}/salida', {
      params: asis(id, reunion, asistente),
      body: { motivo, detalle: detalle?.trim() || null },
    }),
  )
}

export function reingreso(id: string, reunion: string, asistente: string, autorizacionTardio: AutorizacionRegistro | null = null): Promise<Asistente> {
  return exigir(
    api().POST('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/asistentes/{asistente_id}/reingreso', {
      params: asis(id, reunion, asistente),
      body: { autorizacion_tardio: autorizacionTardio },
    }),
  )
}

/** Reenvía por WhatsApp la confirmación de asistencia, si se quiere a otro número (422 si no hay teléfono o línea activa). */
export function reenviarConfirmacion(id: string, reunion: string, asistente: string, telefono: string): Promise<Asistente> {
  return exigir(
    api().POST('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/asistentes/{asistente_id}/confirmacion', {
      params: asis(id, reunion, asistente),
      body: { telefono },
    }),
  )
}

/** Asigna (o quita con `null`) el rótulo Code 128 con que el asistente vota en papel. */
export function asignarRotulo(id: string, reunion: string, asistente: string, codigo: string | null): Promise<Asistente> {
  return exigir(
    api().PUT('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/asistentes/{asistente_id}/rotulo', {
      params: asis(id, reunion, asistente),
      body: { codigo },
    }),
  )
}

export function poderes(id: string, reunion: string): Promise<Poder[]> {
  return exigir(api().GET('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/poderes', { params: r(id, reunion) }))
}

export function revisarPoder(id: string, reunion: string, poderId: string, estado: EstadoPoder, motivo?: string): Promise<Poder> {
  return exigir(
    api().PUT('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/poderes/{poder_id}/estado', {
      params: { path: { copropiedad_id: id, reunion_id: reunion, poder_id: poderId } },
      body: { estado, motivo: motivo?.trim() || null },
    }),
  )
}

/** Hoja de rótulos Code 128 en PDF para recortar (`PREFIJO-0001`…). */
/** Planilla de firmas de asistencia en PDF, con el padrón fijado al convocar. */
export function descargarPlanillaFirmas(id: string, reunion: string) {
  return descargar(
    api().GET('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/planilla-firmas', { params: r(id, reunion), parseAs: 'blob' }),
    'planilla-firmas.pdf',
  )
}

/** Hoja de códigos de registro en PDF: una tarjeta por propietario (asambleas virtuales y mixtas). */
export function descargarHojaCodigos(id: string, reunion: string) {
  return descargar(
    api().GET('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/codigos-registro/hoja', { params: r(id, reunion), parseAs: 'blob' }),
    'codigos-registro.pdf',
  )
}

/** Genera códigos nuevos para todos los bienes: los anteriores dejan de valer. */
export function regenerarCodigos(id: string, reunion: string): Promise<{ bienes: number }> {
  return exigir(api().POST('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/codigos-registro/regenerar', { params: r(id, reunion) }))
}

/** Registros que las personas enviaron desde la página pública, para validarlos en la mesa. */
export function listarAutorregistros(id: string, reunion: string): Promise<FilaAutorregistro[]> {
  return exigir(api().GET('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/autorregistros', { params: r(id, reunion) }))
}

/** Cómo se aprueba un autorregistro. */
export interface OpcionesAprobacion {
  /** Con el registro cerrado, quién autoriza que esta persona entre (exige `asambleas.conducir`). */
  autorizacionTardio?: AutorizacionRegistro | null
  /** El poder se entregó en físico o por WhatsApp (cumple la exigencia de soporte sin archivo). */
  soporteAparte?: boolean
  /** Está en la sala: queda presente y cuenta para el quórum ya (siempre en una presencial; opcional en una mixta). */
  enSala?: boolean
}

/** Aprueba y crea al asistente; con otro documento entra como apoderado y puede exigir el soporte. */
export function aprobarAutorregistro(id: string, reunion: string, autorregistro: string, soporteArchivoId: string | null, opciones: OpcionesAprobacion = {}): Promise<RegistroAsistente> {
  return exigir(
    api().POST('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/autorregistros/{autorregistro_id}/aprobar', {
      params: { path: { copropiedad_id: id, reunion_id: reunion, autorregistro_id: autorregistro } },
      body: { soporte_archivo_id: soporteArchivoId, soporte_aparte: (opciones.soporteAparte ?? false) && !soporteArchivoId, en_sala: opciones.enSala ?? false, autorizacion_tardio: opciones.autorizacionTardio ?? null },
    }),
  )
}

/** Corrige los datos de un registro pendiente (un documento o un celular mal escritos) antes de aprobarlo. */
export async function corregirAutorregistro(id: string, reunion: string, autorregistro: string, datos: CorreccionAutorregistro): Promise<void> {
  await exigir(
    api().PATCH('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/autorregistros/{autorregistro_id}', {
      params: { path: { copropiedad_id: id, reunion_id: reunion, autorregistro_id: autorregistro } },
      body: datos,
    }),
  )
}

/** Rechaza el registro: el inmueble queda libre para otro intento. */
export async function rechazarAutorregistro(id: string, reunion: string, autorregistro: string, motivo: string): Promise<void> {
  await exigir(
    api().POST('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/autorregistros/{autorregistro_id}/rechazar', {
      params: { path: { copropiedad_id: id, reunion_id: reunion, autorregistro_id: autorregistro } },
      body: { motivo: motivo.trim() || null },
    }),
  )
}

export function reenviarConvocatoria(id: string, reunion: string, canales: { whatsapp: boolean; correo: boolean }): Promise<ResultadoConvocatoria> {
  return exigir(
    api().POST('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/convocatoria/reenvio', { params: r(id, reunion), body: canales }),
  )
}

/** Paquete de rótulos: la serie (solo números), los ejemplares de cada número y cuántos van por línea. */
export interface PaqueteRotulos {
  desde: number
  cantidad: number
  /** Ejemplares idénticos de cada número (uno por pregunta que se vote en papel). */
  copias: number
  /** Rótulos por línea; cada número empieza en una línea nueva. */
  porFila: number
}

export function imprimirRotulos(id: string, p: PaqueteRotulos) {
  return descargar(
    api().POST('/api/v1/copropiedades/{copropiedad_id}/asambleas/rotulos', { params: ph(id), body: { desde: p.desde, cantidad: p.cantidad, copias: p.copias, por_fila: p.porFila }, parseAs: 'blob' }),
    'rotulos.pdf',
  )
}

// Preguntas y votos --------------------------------------------------------------------------

export function preguntas(id: string, reunion: string): Promise<Pregunta[]> {
  return exigir(api().GET('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/preguntas', { params: r(id, reunion) }))
}

/** Reordena las preguntas en borrador (arrastrar y soltar): `ids` en el orden nuevo; las ya abiertas conservan su lugar. */
export function reordenarPreguntas(id: string, reunion: string, ids: string[]): Promise<Pregunta[]> {
  return exigir(api().PUT('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/preguntas/orden', { params: r(id, reunion), body: { ids } }))
}

export function crearPregunta(id: string, reunion: string, datos: NuevaPregunta, clave: string): Promise<Pregunta> {
  return exigir(api().POST('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/preguntas', { params: r(id, reunion), body: datos, headers: idempotencia(clave) }))
}

/** Reemplaza la definición (solo en borrador; 409 `conflicto_estado` si ya se abrió). */
export function editarPregunta(id: string, reunion: string, preguntaId: string, datos: NuevaPregunta): Promise<Pregunta> {
  return exigir(api().PUT('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/preguntas/{pregunta_id}', { params: preg(id, reunion, preguntaId), body: datos }))
}

export async function borrarPregunta(id: string, reunion: string, preguntaId: string): Promise<void> {
  await exigir(api().DELETE('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/preguntas/{pregunta_id}', { params: preg(id, reunion, preguntaId) }))
}

/** Abrir (avisa a los presentes por WhatsApp), cerrar (guarda el escrutinio) o anular (con motivo). */
export function cambiarPregunta(id: string, reunion: string, preguntaId: string, accion: AccionPregunta, motivo?: string): Promise<Pregunta> {
  return exigir(
    api().PUT('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/preguntas/{pregunta_id}/estado', {
      params: preg(id, reunion, preguntaId),
      body: { accion, motivo: motivo?.trim() || null },
    }),
  )
}

/**
 * Voto en la sala por **todos** los bienes habilitados del asistente. La `Idempotency-Key` es
 * obligatoria: una por lectura, reutilizada si se reintenta tras un corte (`registrado: false`).
 */
export function votar(id: string, reunion: string, preguntaId: string, datos: NuevoVoto, clave: string): Promise<Voto> {
  return exigir(
    api().POST('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/preguntas/{pregunta_id}/votos', {
      params: { ...preg(id, reunion, preguntaId), header: { 'Idempotency-Key': clave } },
      body: datos,
    }),
  )
}

export function resultados(id: string, reunion: string, preguntaId: string): Promise<ResultadosPregunta> {
  return exigir(api().GET('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/preguntas/{pregunta_id}/resultados', { params: preg(id, reunion, preguntaId) }))
}

/** Bien → opción. En reservadas exige `asambleas.votos.ver_detalle` y la consulta queda auditada. */
export function detalleVotos(id: string, reunion: string, preguntaId: string): Promise<DetalleVoto[]> {
  return exigir(api().GET('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/preguntas/{pregunta_id}/detalle', { params: preg(id, reunion, preguntaId) }))
}

/** Crea los roles de los elegidos (consejo, revisor, comité) y termina los del periodo anterior. */
export function aplicarEleccion(id: string, reunion: string, preguntaId: string, vigenteHasta: string | null): Promise<Elegido[]> {
  return exigir(
    api().POST('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/preguntas/{pregunta_id}/eleccion', {
      params: preg(id, reunion, preguntaId),
      body: { vigente_hasta: vigenteHasta },
    }),
  )
}

// Acta ---------------------------------------------------------------------------------------

/** Datos del acta ya calculados, para revisarla antes del PDF (el contrato lo tipa `object`, S17). */
export async function vistaActa(id: string, reunion: string): Promise<DatosActa> {
  return exigir(api().GET('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/acta', { params: r(id, reunion) }))
}

/** Genera (o regenera mientras no se apruebe) el PDF del acta. */
export function generarActa(id: string, reunion: string): Promise<Reunion> {
  return exigir(api().POST('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/acta', { params: r(id, reunion) }))
}

/** Liga el escaneo firmado (`firmada`, con `archivoId`), aprueba o publica el acta. */
export function avanzarActa(id: string, reunion: string, paso: PasoActa, archivoId: string | null = null): Promise<Reunion> {
  return exigir(
    api().PUT('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/acta/estado', { params: r(id, reunion), body: { paso, archivo_id: archivoId } }),
  )
}

// Reportes -----------------------------------------------------------------------------------

export function reporteAsistencia(id: string, reunion: string): Promise<FilaAsistencia[]> {
  return exigir(api().GET('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/reportes/asistencia', { params: r(id, reunion) }))
}

export function descargarAsistencia(id: string, reunion: string) {
  return descargar(
    api().GET('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/reportes/asistencia', { params: { ...r(id, reunion), query: { formato: 'csv' } }, parseAs: 'blob' }),
    'asistencia.csv',
  )
}

/** Votos de una pregunta en CSV (en reservadas, la opción solo con permiso y auditada). */
export function descargarVotos(id: string, reunion: string, preguntaId: string) {
  return descargar(
    api().GET('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/reportes/votos/{pregunta_id}', {
      params: { ...preg(id, reunion, preguntaId), query: { formato: 'csv' } },
      parseAs: 'blob',
    }),
    'votos.csv',
  )
}

export function participacionPorCanal(id: string, reunion: string): Promise<CanalesPregunta[]> {
  return exigir(api().GET('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/reportes/canales', { params: r(id, reunion) }))
}

/** Costo estimado de WhatsApp (`asambleas.convocar`). */
export function costoWhatsapp(id: string, reunion: string): Promise<CostoWhatsapp> {
  return exigir(api().GET('/api/v1/copropiedades/{copropiedad_id}/asambleas/{reunion_id}/reportes/costo-whatsapp', { params: r(id, reunion) }))
}
