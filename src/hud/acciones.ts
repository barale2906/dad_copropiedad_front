/**
 * Catálogo de acciones de una fila: el mismo verbo lleva siempre el mismo icono y el mismo tono en
 * toda la aplicación. Lo dibuja `HudAccion`; para un verbo nuevo se agrega aquí una entrada.
 */
import type { Component } from 'vue'
import IArrowBackUp from '~icons/tabler/arrow-back-up'
import IArrowDown from '~icons/tabler/arrow-down'
import IArrowUp from '~icons/tabler/arrow-up'
import IArrowsExchange from '~icons/tabler/arrows-exchange'
import IAlertTriangle from '~icons/tabler/alert-triangle'
import IBan from '~icons/tabler/ban'
import IBarcode from '~icons/tabler/barcode'
import IBrandWhatsapp from '~icons/tabler/brand-whatsapp'
import ICalendarCheck from '~icons/tabler/calendar-check'
import ICalendarPlus from '~icons/tabler/calendar-plus'
import ICash from '~icons/tabler/cash'
import IChartBar from '~icons/tabler/chart-bar'
import IChecks from '~icons/tabler/checks'
import ICircleCheck from '~icons/tabler/circle-check'
import ICircleX from '~icons/tabler/circle-x'
import IClockEdit from '~icons/tabler/clock-edit'
import IClockPause from '~icons/tabler/clock-pause'
import ICornerUpLeft from '~icons/tabler/corner-up-left'
import IDoorEnter from '~icons/tabler/door-enter'
import IDoorExit from '~icons/tabler/door-exit'
import IDownload from '~icons/tabler/download'
import IEdit from '~icons/tabler/edit'
import IEye from '~icons/tabler/eye'
import IEyeOff from '~icons/tabler/eye-off'
import IFileExport from '~icons/tabler/file-export'
import IFileInvoice from '~icons/tabler/file-invoice'
import IFileTypePdf from '~icons/tabler/file-type-pdf'
import IFileZip from '~icons/tabler/file-zip'
import IFolderOpen from '~icons/tabler/folder-open'
import IHistory from '~icons/tabler/history'
import IHomePlus from '~icons/tabler/home-plus'
import IKey from '~icons/tabler/key'
import ILockOpen from '~icons/tabler/lock-open'
import ILock from '~icons/tabler/lock'
import IMessages from '~icons/tabler/messages'
import IPackageExport from '~icons/tabler/package-export'
import IPackageImport from '~icons/tabler/package-import'
import IPencil from '~icons/tabler/pencil'
import IPhone from '~icons/tabler/phone'
import IPlayerPause from '~icons/tabler/player-pause'
import IPlayerPlay from '~icons/tabler/player-play'
import IPlayerStop from '~icons/tabler/player-stop'
import IPlus from '~icons/tabler/plus'
import IPointer from '~icons/tabler/pointer'
import IProgressCheck from '~icons/tabler/progress-check'
import IQrcode from '~icons/tabler/qrcode'
import IReceiptRefund from '~icons/tabler/receipt-refund'
import IReceiptTax from '~icons/tabler/receipt-tax'
import IRefresh from '~icons/tabler/refresh'
import ISettings from '~icons/tabler/settings'
import IShieldCheck from '~icons/tabler/shield-check'
import ITag from '~icons/tabler/tag'
import IToggleLeft from '~icons/tabler/toggle-left'
import IToggleRight from '~icons/tabler/toggle-right'
import ITrash from '~icons/tabler/trash'
import IUserCheck from '~icons/tabler/user-check'
import IUserPlus from '~icons/tabler/user-plus'
import IUserX from '~icons/tabler/user-x'
import IVersions from '~icons/tabler/versions'
import IWriting from '~icons/tabler/writing'
import IX from '~icons/tabler/x'

/** `peligro`: quita, anula o rechaza; `precaucion`: detiene o devuelve algo que se puede retomar. */
export type TonoAccion = 'peligro' | 'precaucion'

interface Accion {
  icono: Component
  tono?: TonoAccion
}

export const ACCIONES = {
  abrir: { icono: IFolderOpen },
  activar: { icono: IToggleRight },
  actualizar: { icono: IRefresh },
  agregar: { icono: IPlus },
  bloquear: { icono: ILock },
  'agregar-inmueble': { icono: IHomePlus },
  anular: { icono: IBan, tono: 'peligro' },
  aplazar: { icono: IClockPause, tono: 'precaucion' },
  aplicar: { icono: IChecks },
  aprobar: { icono: ICircleCheck },
  asignar: { icono: IUserPlus },
  bajar: { icono: IArrowDown },
  calendario: { icono: ICalendarCheck },
  cerrar: { icono: IX },
  conciliar: { icono: IArrowsExchange },
  corregir: { icono: IEdit },
  desactivar: { icono: IToggleLeft, tono: 'precaucion' },
  descargar: { icono: IDownload },
  deshacer: { icono: IArrowBackUp, tono: 'precaucion' },
  editar: { icono: IPencil },
  elegir: { icono: IPointer },
  entregar: { icono: IPackageExport },
  facturar: { icono: IFileInvoice },
  fiscal: { icono: IReceiptTax },
  generar: { icono: IFileExport },
  gestionar: { icono: ISettings },
  historial: { icono: IHistory },
  horario: { icono: IClockEdit },
  ingreso: { icono: IDoorEnter },
  iniciar: { icono: IPlayerPlay },
  liberar: { icono: ILockOpen },
  llamar: { icono: IPhone },
  mensajes: { icono: IMessages },
  'no-asistio': { icono: IUserX, tono: 'precaucion' },
  'nota-credito': { icono: IReceiptRefund },
  ocultar: { icono: IEyeOff },
  pagar: { icono: ICash },
  pausar: { icono: IPlayerPause, tono: 'precaucion' },
  pdf: { icono: IFileTypePdf },
  permisos: { icono: IKey },
  poder: { icono: IWriting },
  prorrogar: { icono: ICalendarPlus },
  qr: { icono: IQrcode },
  quitar: { icono: ITrash, tono: 'peligro' },
  recibir: { icono: IPackageImport },
  rechazar: { icono: ICircleX, tono: 'peligro' },
  registrar: { icono: IUserCheck },
  reportar: { icono: IAlertTriangle, tono: 'precaucion' },
  responder: { icono: ICornerUpLeft },
  resultados: { icono: IChartBar },
  rotulo: { icono: IBarcode },
  salida: { icono: IDoorExit, tono: 'precaucion' },
  subir: { icono: IArrowUp },
  tarifa: { icono: ITag },
  terminar: { icono: IPlayerStop, tono: 'precaucion' },
  tramitar: { icono: IProgressCheck },
  ver: { icono: IEye },
  verificar: { icono: IShieldCheck },
  version: { icono: IVersions },
  whatsapp: { icono: IBrandWhatsapp },
  zip: { icono: IFileZip },
} satisfies Record<string, Accion>

export type NombreAccion = keyof typeof ACCIONES
