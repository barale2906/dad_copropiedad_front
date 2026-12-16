/**
 * Las cargas por planilla sobre bienes que ya existen (censo, mascotas y vehículos): qué columnas
 * tiene cada una, cómo se previsualiza y qué se informa. Comparten el mismo flujo.
 */
import type { Importacion } from '@/api/tipos'
import {
  confirmarImportacionCenso,
  confirmarImportacionMascotas,
  confirmarImportacionVehiculos,
  descargarPlantillaCenso,
  descargarPlantillaMascotas,
  descargarPlantillaVehiculos,
  importarCenso,
  importarMascotas,
  importarVehiculos,
} from './api'
import { CALIDAD } from './censo'

export interface VistaPreviaCarga {
  importacion: Importacion
  /** Celdas ya como se muestran, una por columna. */
  filas: Record<string, string>[]
}

export interface Carga {
  /** Nombre de la planilla en el campo de archivo y en los errores. */
  planilla: string
  descripcion: string
  /** Columnas de la planilla y qué se escribe en ellas. */
  campos: readonly (readonly [string, string])[]
  columnas: { clave: string; titulo: string; alinear?: 'fin' }[]
  accion: string
  tituloTabla: string
  descargarPlantilla(idEntidad: string): Promise<unknown>
  previsualizar(idEntidad: string, archivo: File): Promise<VistaPreviaCarga>
  confirmar(idEntidad: string, importacionId: string, clave: string): Promise<Importacion>
  /** Lo que se agregará, según el resumen de la vista previa. */
  anuncio(resumen: Importacion['resumen']): string
  /** Lo que se agregó, según el resumen ya aplicado. */
  resultado(resumen: Importacion['resumen']): string
}

const siNo = (valor: boolean) => (valor ? 'Sí' : '—')
const cambio = (agrega: boolean) => (agrega ? 'Se agrega' : 'Ya estaba')
const BIEN = [
  ['codigo', 'Elíjalo en la lista de la plantilla (hoja «Códigos»).'],
  ['agrupacion y numero', 'Se llenan solos con el código; no los cambie.'],
] as const
const COLUMNA_FILA = { clave: 'fila', titulo: 'Fila', alinear: 'fin' as const }
const COLUMNA_BIEN = { clave: 'codigo', titulo: 'Bien' }
const COLUMNA_CAMBIO = { clave: 'agrega', titulo: 'Cambio' }

const censo: Carga = {
  planilla: 'Planilla del censo',
  descripcion:
    'Cargue propietarios, residentes y la persona principal de bienes que ya existen. Solo agrega: cargar dos veces no duplica, y no cambia propietarios ni la persona principal ya registrados. Esta carga no se puede revertir.',
  campos: [
    ...BIEN,
    ['nombre y documento', 'Obligatorios. tipo_documento: CC, CE, TI, RC, PA, PPT o NIT.'],
    ['telefono y correo', 'Contacto de la persona.'],
    ['propietario', 'si o no.'],
    ['porcentaje', 'Participación del propietario; obligatorio si el bien tiene varios (deben sumar 100).'],
    ['residente', 'si o no (si vive u ocupa el bien).'],
    [
      'calidad',
      'De quien reside sin ser dueño: tenedor (arrendatario), familiar, huesped_temporal o empleado_domestico. Un propietario que reside no la necesita.',
    ],
    ['principal', 'si en la persona encargada del bien: una sola por bien.'],
  ],
  columnas: [
    COLUMNA_FILA,
    COLUMNA_BIEN,
    { clave: 'propietario', titulo: 'Propietario' },
    { clave: 'calidad', titulo: 'Reside como' },
    { clave: 'principal', titulo: 'Principal' },
    COLUMNA_CAMBIO,
  ],
  accion: 'Registrar el censo',
  tituloTabla: 'Censo que se registrará',
  descargarPlantilla: descargarPlantillaCenso,
  async previsualizar(id, archivo) {
    const r = await importarCenso(id, archivo)
    return {
      importacion: r.importacion,
      filas: r.filas.map((f) => ({
        fila: String(f.fila),
        codigo: f.codigo,
        propietario: f.propietario ? 'Sí' : 'No',
        calidad: f.calidad ? CALIDAD[f.calidad] : '—',
        principal: siNo(f.principal),
        agrega: cambio(f.agrega),
      })),
    }
  },
  confirmar: confirmarImportacionCenso,
  anuncio: (r) => `Se agregarán ${r.titulares} propietarios y ${r.residentes} residentes en ${r.bienes_privados} bienes.`,
  resultado: (r) => `Listo: se registraron ${r.titulares} propietarios y ${r.residentes} residentes (${r.personas_nuevas} personas nuevas).`,
}

const DOCUMENTO_RESPONSABLE = [
  'documento_responsable',
  'Opcional: documento de un propietario o residente de ese bien. Cargue primero el censo.',
] as const

const mascotas: Carga = {
  planilla: 'Planilla de mascotas',
  descripcion:
    'Cargue las mascotas de bienes que ya existen, una fila por mascota. Solo agrega: no repite una mascota del mismo bien, especie y nombre. Esta carga no se puede revertir.',
  campos: [
    ...BIEN,
    ['especie y nombre', 'Obligatorios. especie: perro, gato u otro.'],
    ['raza', 'Opcional.'],
    ['potencialmente_peligrosa y esterilizada', 'si o no.'],
    ['vacunas_vencen', 'Fecha AAAA-MM-DD.'],
    ['poliza_numero y poliza_vence', 'Póliza de responsabilidad civil.'],
    DOCUMENTO_RESPONSABLE,
  ],
  columnas: [
    COLUMNA_FILA,
    COLUMNA_BIEN,
    { clave: 'especie', titulo: 'Especie' },
    { clave: 'nombre', titulo: 'Nombre' },
    COLUMNA_CAMBIO,
  ],
  accion: 'Registrar las mascotas',
  tituloTabla: 'Mascotas que se registrarán',
  descargarPlantilla: descargarPlantillaMascotas,
  async previsualizar(id, archivo) {
    const r = await importarMascotas(id, archivo)
    return {
      importacion: r.importacion,
      filas: r.filas.map((f) => ({
        fila: String(f.fila),
        codigo: f.codigo,
        especie: f.especie,
        nombre: f.nombre,
        agrega: cambio(f.agrega),
      })),
    }
  },
  confirmar: confirmarImportacionMascotas,
  anuncio: (r) => `Se agregarán ${r.mascotas} mascotas en ${r.bienes_privados} bienes.`,
  resultado: (r) => `Listo: se registraron ${r.mascotas} mascotas.`,
}

const vehiculos: Carga = {
  planilla: 'Planilla de vehículos',
  descripcion:
    'Cargue los vehículos de bienes que ya existen, una fila por vehículo. Solo agrega: no repite una placa ni la mueve de bien. Esta carga no se puede revertir.',
  campos: [
    ...BIEN,
    ['tipo', 'Obligatorio: carro, moto, bicicleta u otro.'],
    ['placa', 'Obligatoria para carros y motos.'],
    ['marca y color', 'Opcionales.'],
    DOCUMENTO_RESPONSABLE,
  ],
  columnas: [COLUMNA_FILA, COLUMNA_BIEN, { clave: 'tipo', titulo: 'Tipo' }, COLUMNA_CAMBIO],
  accion: 'Registrar los vehículos',
  tituloTabla: 'Vehículos que se registrarán',
  descargarPlantilla: descargarPlantillaVehiculos,
  async previsualizar(id, archivo) {
    const r = await importarVehiculos(id, archivo)
    return {
      importacion: r.importacion,
      filas: r.filas.map((f) => ({ fila: String(f.fila), codigo: f.codigo, tipo: f.tipo, agrega: cambio(f.agrega) })),
    }
  },
  confirmar: confirmarImportacionVehiculos,
  anuncio: (r) => `Se agregarán ${r.vehiculos} vehículos en ${r.bienes_privados} bienes.`,
  resultado: (r) => `Listo: se registraron ${r.vehiculos} vehículos.`,
}

export const CARGAS = { censo, mascotas, vehiculos } as const
