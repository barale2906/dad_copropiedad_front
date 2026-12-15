import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { limpiar } from '@/api/tokens'
import * as u from '@/modulos/unidades/api'
import { textoDependencia, textoImpedimento } from '@/modulos/unidades/importaciones'
import ImportarView from '@/modulos/unidades/vistas/ImportarView.vue'
import { useEntidad } from '@/stores/entidad'
import { useSesion } from '@/stores/sesion'
import { conRespuesta, prepararConDemo } from '../ayudantes'

const PH = '01930000-0000-7000-8000-000000000001'
const ENCABEZADO = 'agrupacion;numero;coeficiente;propietario;documento'
const planilla = (...filas: string[]) => new File([[ENCABEZADO, ...filas].join('\n')], 'b.csv')

beforeEach(async () => {
  limpiar(false)
  setActivePinia(createPinia())
  prepararConDemo()
  await useSesion().iniciar('admin', 'x')
  await useEntidad().entrar(PH)
})

async function montar() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: ImportarView },
      { path: '/e/:entidadId/:seccion/:accion?/:id?', name: 'modulo', component: ImportarView },
    ],
  })
  await router.push(`/e/${PH}/unidades/importar`)
  const w = mount(ImportarView, { global: { plugins: [router] }, attachTo: document.body })
  await flushPromises()
  return w
}

async function previsualizar(w: Awaited<ReturnType<typeof montar>>, archivo: File) {
  const campo = w.get<HTMLInputElement>('input[type="file"]')
  Object.defineProperty(campo.element, 'files', { value: [archivo], configurable: true })
  await campo.trigger('change')
  await w.get('form').trigger('submit')
  // Leer el archivo no es inmediato: se espera a que llegue la vista previa.
  await vi.waitFor(() => expect(w.text()).toContain('filas son válidas'))
  await flushPromises()
}

const boton = (w: Awaited<ReturnType<typeof montar>>, texto: string) =>
  w.findAll('button').find((b) => b.text() === texto)!

const bloqueado = (w: Awaited<ReturnType<typeof montar>>) => boton(w, 'Crear los bienes').attributes('disabled') !== undefined

describe('suma de coeficientes en la vista previa', () => {
  it('si no suma 100 % avisa y no deja cargar', async () => {
    const w = await montar()
    await previsualizar(w, planilla('T3;101;60,04;Ana;1', 'T3;102;40 %;Luis;2'))
    expect(w.text()).toContain('Suma de los coeficientes del archivo: 100,040000 %')
    expect(w.text()).toContain('Sobra 0,040000 % para 100 %')
    expect(w.text()).toContain('No se puede cargar así')
    expect(bloqueado(w)).toBe(true)
    expect(w.find('input[type="checkbox"]').exists()).toBe(false)
    w.unmount()
  })

  it('tampoco deja cargar si algún bien viene sin coeficiente', async () => {
    const w = await montar()
    await previsualizar(w, planilla('T3;101;100;Ana;1', 'T3;102;;;'))
    expect(w.text()).toContain('Hay 1 bienes sin coeficiente')
    expect(bloqueado(w)).toBe(true)
    w.unmount()
  })

  it('con el 100 % carga y no ofrece hacer otra', async () => {
    const w = await montar()
    await previsualizar(w, planilla('T3;101;60;Ana;1', 'T3;102;40;Luis;2'))
    expect(w.text()).toContain('Cuadra con 100 %')
    expect(bloqueado(w)).toBe(false)
    await boton(w, 'Crear los bienes').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('Falta aprobar los coeficientes')
    expect(boton(w, 'Hacer otra')).toBeUndefined()
    w.unmount()
  })
})

describe('aprobar los coeficientes de la carga', () => {
  /** Carga aplicada; `valido` simula un cuadro que suma 100 % (en el demo ya hay uno vigente). */
  async function cargarYMontar(valido: boolean) {
    const previa = await u.importarBienes(PH, planilla('T3;101;100;Ana;900'))
    const aplicada = await u.confirmarImportacionBienes(PH, previa.importacion.id, 'k1')
    if (valido) {
      const cuadro = { id: aplicada.resumen.cuadro_borrador_id, version: 3, estado: 'borrador', creado_en: '2026-12-15T00:00:00Z' }
      conRespuesta('GET', /\/cuadros-coeficientes\/[^/]+$/, () =>
        Response.json({ cuadro, coeficientes: [], revision: { suma: '1', diferencia: '0', faltantes: [], sobrantes: [], valido: true } }),
      )
    }
    return montar()
  }

  async function aprobar(w: Awaited<ReturnType<typeof montar>>) {
    await boton(w, 'Aprobar coeficientes').trigger('click')
    await boton(w, 'Aprobar').trigger('click')
    await flushPromises()
  }

  it('avisa que falta el paso y, si el cuadro no suma 100 %, dice dónde corregirlo', async () => {
    const w = await cargarYMontar(false)
    expect(w.text()).toContain('Falta un paso: aprobar los coeficientes')
    expect(w.text()).toContain('Todavía no se pueden aprobar')
    expect(w.text()).toContain('Corregir en Coeficientes')
    expect(boton(w, 'Aprobar coeficientes')).toBeUndefined()
    w.unmount()
  })

  it('aprueba desde la misma pantalla', async () => {
    const w = await cargarYMontar(true)
    conRespuesta('POST', /\/activar$/, () => Response.json({ id: 'x', version: 3, estado: 'vigente', creado_en: '2026-12-15T00:00:00Z' }))
    await aprobar(w)
    expect(w.text()).toContain('Coeficientes aprobados')
    expect(w.text()).not.toContain('Falta un paso')
    w.unmount()
  })

  it('si no se puede aprobar, muestra el motivo y el aviso sigue', async () => {
    const w = await cargarYMontar(true)
    conRespuesta('POST', /\/activar$/, () =>
      Response.json({ error: { codigo: 'conflicto', mensaje: 'Hay una asamblea instalada.' } }, { status: 409 }),
    )
    await aprobar(w)
    expect(w.text()).toContain('Hay una asamblea instalada.')
    expect(w.text()).toContain('Falta un paso')
    w.unmount()
  })

  it('al revertir la carga el aviso desaparece', async () => {
    const w = await cargarYMontar(false)
    await boton(w, 'Revertir').trigger('click')
    await flushPromises()
    await w.get('textarea').setValue('Archivo equivocado')
    await w.get('dialog form').trigger('submit')
    await flushPromises()
    expect(w.text()).not.toContain('Falta un paso')
    w.unmount()
  })
})

describe('revertir una carga', () => {
  async function cargar() {
    const previa = await u.importarBienes(PH, planilla('T3;101;100 %;Ana;900'))
    await u.confirmarImportacionBienes(PH, previa.importacion.id, 'k1')
    return previa.importacion.id
  }

  it('confirma con motivo, borra lo cargado y marca la carga como revertida', async () => {
    await cargar()
    const w = await montar()
    await boton(w, 'Revertir').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('Se borrarán 1 bienes, 1 personas, 1 titulares, 1 agrupaciones')
    await w.get('textarea').setValue('Archivo equivocado')
    await w.get('dialog form').trigger('submit')
    await flushPromises()
    expect(w.text()).toContain('Carga revertida: se borraron 1 bienes.')
    expect(w.text()).toContain('Revertida')
    expect(w.text()).toContain('Motivo: Archivo equivocado')
    expect((await u.listarBienes(PH, undefined, { q: 'T3-101' })).datos).toHaveLength(0)
    w.unmount()
  })

  it('si ya se usa lo cargado, dice por qué y no ofrece borrar', async () => {
    const id = await cargar()
    conRespuesta('GET', /\/reversion$/, () =>
      Response.json({
        impedimento: 'con_dependencias',
        registros: { bienes_privados: 1, personas: 1, titulares: 1, agrupaciones: 1, cuadros: 0, editados: 0 },
        dependencias: [{ concepto: 'reservas', cantidad: 2 }],
      }),
    )
    const w = await montar()
    await boton(w, 'Revertir').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('ya se usa lo que creó')
    expect(w.text()).toContain('2 reservas')
    expect(w.find('dialog[open]').exists()).toBe(false)
    expect((await u.revisarReversion(PH, id)).registros.bienes_privados).toBe(1)
    w.unmount()
  })

  it('pone en palabras los impedimentos y lo que usa la carga', () => {
    expect(textoImpedimento('sin_registro')).toContain('antes de que se pudiera revertir')
    expect(textoDependencia({ concepto: 'cuadro_activado', cantidad: 1 })).toBe('1 cuadros de coeficientes ya activados')
    expect(textoDependencia({ concepto: 'cargos_pendientes', cantidad: 3 })).toBe('3 cargos pendientes')
  })
})
