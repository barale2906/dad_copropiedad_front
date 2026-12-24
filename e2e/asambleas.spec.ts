import { expect, type Page, test } from '@playwright/test'
import { entrar } from './utilidades'

const PH = '01930000-0000-7000-8000-000000000001'
const vid = (n: number) => `01930000-0000-7000-8000-${String(n).padStart(12, '0')}`

async function abrir(page: Page, ruta: string) {
  await entrar(page, 'uno')
  await expect(page).toHaveURL(new RegExp(`/e/${PH}`))
  await page.goto(`/e/${PH}/asambleas/${ruta}`)
}

/** `YYYY-MM-DDT18:00` dentro de `dias` días, como lo pide un `datetime-local`. */
function enDias(dias: number) {
  const f = new Date(Date.now() + dias * 86_400_000)
  return `${f.toISOString().slice(0, 10)}T18:00`
}

test.describe('asambleas', () => {
  test('preparar y convocar una asamblea ordinaria', async ({ page }) => {
    await abrir(page, 'convocar')
    await page.getByLabel('Título').fill('Ordinaria de prueba')
    await page.getByLabel('Fecha y hora').fill(enDias(5))
    await expect(page.getByText(/al menos 15 días calendario/)).toBeVisible()
    await page.getByLabel('Fecha y hora').fill(enDias(30))
    await expect(page.getByText(/al menos 15 días calendario/)).toHaveCount(0)
    await page.getByLabel('Lugar').fill('Salón social')
    await page.getByRole('button', { name: 'Crear y seguir' }).click()

    await expect(page.getByRole('heading', { name: 'Preparar: Ordinaria de prueba' })).toBeVisible()
    // Una ordinaria nace con el orden del día habitual; se le agrega un punto y se sube con el botón (la alternativa de arrastrar).
    const orden = page.getByRole('list', { name: 'Orden del día' })
    await expect(orden).toContainText('Lectura y aprobación del orden del día')
    await page.getByLabel('Punto nuevo').fill('Punto adicional')
    await page.getByRole('button', { name: 'Agregar punto' }).click()
    await expect(orden.getByRole('listitem').last()).toContainText('Punto adicional')
    await page.getByRole('button', { name: 'Subir «Punto adicional»' }).click()
    await expect(orden.getByRole('listitem').last()).toContainText('Proposiciones y varios')

    await page.getByRole('navigation', { name: 'Pasos para convocar' }).getByRole('button', { name: /Convocatoria/ }).click()
    await page.getByRole('button', { name: 'Ver vista previa' }).click()
    await expect(page.getByText('el padrón queda fijo')).toBeVisible()
    await page.getByRole('button', { name: 'Convocar', exact: true }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Convocada:' })).toContainText('40 bienes en el padrón')
    await expect(page.getByRole('list', { name: 'Constancias de envío' })).toBeVisible()
  })

  test('la papeleta se adapta al ancho: a la derecha en pantalla grande, debajo en la pequeña y sin desbordar', async ({ page }, info) => {
    const angosto = info.project.name === 'movil'
    await page.setViewportSize(angosto ? { width: 360, height: 800 } : { width: 1440, height: 900 })
    await abrir(page, `registro/${vid(4003)}`)
    await page.getByLabel('Mostrar la papeleta (QR) del asistente al registrarlo').check()
    await page.getByLabel('Buscar en el padrón').fill('T1-401')
    await page.getByRole('list', { name: 'Coincidencias en el padrón' }).getByRole('button', { name: /Registrar a Titular T1-401/ }).click()
    await page.getByLabel('Celular para votar por WhatsApp').press('Enter')
    const papeleta = page.getByRole('region', { name: 'Papeleta de Titular T1-401' })
    await expect(papeleta).toBeVisible()
    const ancho = page.viewportSize()!.width
    const campo = (await page.getByLabel('Buscar en el padrón').boundingBox())!
    const panel = (await papeleta.boundingBox())!
    const qr = (await papeleta.getByRole('img').first().boundingBox())!
    const compartir = (await papeleta.getByRole('button', { name: /Descargar imagen/ }).boundingBox())!
    // Nada se sale de la pantalla: ni el panel, ni el QR, ni sus botones.
    for (const caja of [panel, qr, compartir]) {
      expect(caja.x).toBeGreaterThanOrEqual(0)
      expect(caja.x + caja.width).toBeLessThanOrEqual(ancho + 1)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
    if (angosto) expect(panel.y).toBeGreaterThan(campo.y)
    else expect(panel.x).toBeGreaterThan(campo.x + campo.width - 1)
  })

  test('en 360 px los registros por validar no se recortan', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await abrir(page, `registro/${vid(4003)}`)
    const lista = page.getByRole('list', { name: 'Registros por validar' })
    const aviso = lista.getByText(/El documento no coincide/).first()
    await expect(aviso).toBeVisible()
    // El panel oculta lo que se sale, así que se mide cada caja contra el ancho de la pantalla.
    for (const parte of [lista, aviso]) {
      const caja = (await parte.boundingBox())!
      expect(caja.x + caja.width).toBeLessThanOrEqual(360)
    }
  })

  test('la mesa se maneja con el teclado: del campo a los resultados, entre inmuebles y de vuelta', async ({ page }) => {
    await abrir(page, `registro/${vid(4003)}`)
    const campo = page.getByLabel('Buscar en el padrón')
    await campo.fill('T1-40')
    const coincidencias = page.getByRole('list', { name: 'Coincidencias en el padrón' })
    await expect(coincidencias.getByRole('listitem').nth(1)).toBeVisible()
    await campo.press('ArrowDown')
    const primero = coincidencias.getByRole('listitem').nth(0).getByRole('button').first()
    await expect(primero).toBeFocused()
    // El foco se ve: anillo interior en el botón (el contorno exterior lo recorta el clip-path) y fila resaltada.
    await expect(primero).toHaveCSS('box-shadow', /inset/)
    await expect(coincidencias.getByRole('listitem').nth(0)).toHaveCSS('border-left-width', '4px')
    await page.keyboard.press('ArrowDown')
    await expect(coincidencias.getByRole('listitem').nth(1).getByRole('button').first()).toBeFocused()
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('ArrowUp')
    await expect(campo).toBeFocused()
    await campo.press('Enter')
    await page.keyboard.press('ArrowRight')
    await expect(coincidencias.getByRole('listitem').nth(0).getByRole('button').nth(1)).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(campo).toBeFocused()
    // Registrar sin tocar el ratón: Intro sobre el primer resultado, el celular, Intro y el cursor regresa al campo.
    await campo.fill('T1-401')
    await campo.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(page.getByLabel('Celular para votar por WhatsApp')).toBeFocused()
    await page.keyboard.type('3009876543') // reemplaza el del censo, que llega seleccionado
    await expect(page.getByLabel('Celular para votar por WhatsApp')).toHaveValue('3009876543')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('status').filter({ hasText: 'Titular T1-401 registrado' })).toBeVisible()
    await expect(campo).toBeFocused()
  })

  test('con un celular ya usado, la mesa agrega el inmueble a ese asistente', async ({ page }) => {
    await abrir(page, `registro/${vid(4003)}`)
    const registrar = async (codigo: string) => {
      await page.getByLabel('Buscar en el padrón').fill(codigo)
      await page.getByRole('button', { name: `Registrar a Titular ${codigo} con ${codigo}` }).click()
      await page.getByLabel('Celular para votar por WhatsApp').fill('3009876543')
      await page.keyboard.press('Enter')
    }
    await registrar('T1-401')
    await expect(page.getByRole('status').filter({ hasText: 'Titular T1-401 registrado' })).toBeVisible()
    await registrar('T1-402')
    await expect(page.getByRole('alert').filter({ hasText: 'ya está registrado en esta asamblea con Titular T1-401' })).toBeVisible()
    await page.getByRole('button', { name: 'Agregar T1-402 a Titular T1-401' }).click()
    const dialogo = page.getByRole('dialog', { name: 'Agregar inmueble a Titular T1-401' })
    await dialogo.getByRole('button', { name: 'Con poder para T1-402' }).click()
    await dialogo.getByLabel('El poder se entregó en físico o por WhatsApp').check()
    await dialogo.getByRole('button', { name: 'Agregar con poder' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'T1-402 agregado a Titular T1-401' })).toBeVisible()
  })

  test('la mesa registra con el celular y exige el soporte de los poderes', async ({ page }) => {
    await abrir(page, `registro/${vid(4003)}`)
    await page.getByLabel('Buscar en el padrón').fill('T1-401')
    const coincidencias = page.getByRole('list', { name: 'Coincidencias en el padrón' })
    await coincidencias.getByRole('button', { name: /Registrar a Titular T1-401/ }).click()
    await page.getByLabel('Celular para votar por WhatsApp').press('Enter')
    await expect(page.getByRole('status').filter({ hasText: 'Titular T1-401 registrado con 1 bien(es)' })).toBeVisible()
    // La papeleta es opcional (apagada por omisión): no estorba el registro y el cursor vuelve al campo de búsqueda.
    await expect(page.getByRole('region', { name: /Papeleta de/ })).toHaveCount(0)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByLabel('Buscar en el padrón')).toBeFocused()
    await expect(page.getByRole('list', { name: 'Asistentes' })).toContainText('Titular T1-401')
    await expect(page.getByRole('list', { name: 'Asistentes' })).toContainText('2,500000 %')

    await page.getByLabel('Buscar en el padrón').fill('T1-402')
    await coincidencias.getByRole('button', { name: 'Con poder para T1-402' }).click()
    const poder = page.getByRole('dialog', { name: 'Apoderado de T1-402' })
    await poder.getByLabel('Nombre del apoderado').fill('Ana Apoderada')
    await poder.getByLabel('Documento del apoderado').fill('1010')
    await poder.getByRole('button', { name: 'Registrar apoderado' }).click()
    await expect(poder.getByRole('alert')).toContainText('exige el soporte del poder')
    await poder.getByRole('button', { name: 'Cancelar' }).click()

    const asistentes = page.getByRole('list', { name: 'Asistentes' })
    await asistentes.getByRole('button', { name: 'Salida de Titular T1-101' }).click()
    await page.getByRole('dialog', { name: 'Salida de Titular T1-101' }).getByRole('button', { name: 'Registrar salida' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Salida de Titular T1-101 registrada' })).toBeVisible()
    await asistentes.getByRole('button', { name: 'Reingreso de Titular T1-101' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'volvió a la sala' })).toBeVisible()
  })

  test('sin quórum no se instala; con quórum se conduce el orden del día', async ({ page }) => {
    await abrir(page, `en-vivo/${vid(4003)}`)
    await expect(page.getByRole('meter', { name: 'Quórum por coeficiente' })).toBeVisible()
    await expect(page.getByText('Falta quórum (más del 50 %)')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Instalar la asamblea' })).toBeDisabled()
    // La segunda convocatoria se revisa (fecha, hora y lugar propuestos) y se envía con un solo clic.
    await page.getByRole('button', { name: 'Convocar la segunda reunión' }).click()
    const segunda = page.getByRole('dialog', { name: 'Convocar la segunda reunión' })
    await expect(segunda.getByLabel('Lugar')).toHaveValue('Salón social')
    await segunda.getByLabel('Lugar').fill('Salón comunal')
    await segunda.getByRole('button', { name: 'Convocar y enviar' }).click()
    await expect(page.getByRole('heading', { name: /segunda convocatoria/ })).toBeVisible()

    await page.goto(`/e/${PH}/asambleas/en-vivo/${vid(4004)}`)
    await expect(page.getByText('Hay quórum', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Iniciar «Proposiciones»' }).click()
    await expect(page.getByRole('status').filter({ hasText: '«Proposiciones»: en curso' })).toBeVisible()
    await page.getByRole('button', { name: 'Suspender' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Asamblea suspendida' })).toBeVisible()
    await page.getByRole('button', { name: 'Reanudar' }).click()
    await page.getByRole('button', { name: 'Cerrar la asamblea' }).click()
    await page.getByRole('dialog', { name: 'Cerrar la asamblea' }).getByRole('button', { name: 'Cerrar la asamblea' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Asamblea cerrada' })).toBeVisible()
  })

  test('abrir una pregunta, votar en la sala, cerrar y ver el escrutinio', async ({ page }) => {
    const enunciado = '¿Qué empresa de vigilancia se contrata?'
    await abrir(page, `en-vivo/${vid(4004)}`)
    const preguntas = page.getByRole('list', { name: 'Preguntas' })
    await expect(preguntas).toContainText('¿Aprueba los estados financieros de 2026?')
    await expect(page.getByRole('list', { name: /Resultado parcial de «¿Aprueba los estados financieros/ })).toBeVisible()
    await preguntas.getByRole('button', { name: `Abrir la votación «${enunciado}»` }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Votación abierta.' })).toBeVisible()
    await expect(preguntas.getByRole('link', { name: 'Pasar rótulos por Seguridad Andina' })).toBeVisible()

    await page.getByRole('main').getByRole('link', { name: 'Voto presencial' }).click()
    await page.getByLabel('Pregunta abierta').selectOption({ label: `2. ${enunciado}` })
    await page.getByRole('button', { name: 'Seguridad Andina' }).click()
    await page.getByLabel('Buscar asistente').fill('T1-101')
    await page.getByRole('list', { name: 'Asistentes presentes' }).getByRole('button', { name: 'Elegir a Titular T1-101' }).click()
    await page.getByRole('button', { name: 'Registrar el voto de Titular T1-101' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Voto de Titular T1-101 registrado por T1-101, T1-102' })).toBeVisible()
    await page.getByRole('button', { name: 'Seguridad Andina' }).click()
    await page.getByLabel('Buscar asistente').fill('T1-101')
    await page.getByRole('button', { name: 'Elegir a Titular T1-101' }).click()
    await page.getByRole('button', { name: 'Registrar el voto de Titular T1-101' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'su voto ya quedó registrado' })).toBeVisible()

    await page.getByRole('button', { name: 'Por rótulo' }).click()
    await page.getByRole('button', { name: 'Vigías del Norte' }).click()
    await page.getByLabel('Rótulo del asistente').fill('ASM-9999')
    await page.getByLabel('Rótulo del asistente').press('Enter')
    await expect(page.getByRole('status').filter({ hasText: 'Rótulo ASM-9999: no está presente' })).toBeVisible()

    // Desde la conducción, cada opción lleva directo a pasar sus rótulos, con el cursor en el campo.
    await page.getByRole('link', { name: 'Conducir' }).click()
    await preguntas.getByRole('link', { name: 'Pasar rótulos por Vigías del Norte' }).click()
    await expect(page.getByText('Cada rótulo que pase vota: Vigías del Norte')).toBeVisible()
    await expect(page.getByLabel('Rótulo del asistente')).toBeFocused()

    await page.getByRole('link', { name: 'Conducir' }).click()
    await page.getByRole('button', { name: `Cerrar la votación «${enunciado}»` }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Votación cerrada' })).toBeVisible()
    await page.getByRole('link', { name: `Escrutinio de «${enunciado}»` }).click()
    await expect(page.getByRole('heading', { name: 'Resultados' })).toBeVisible()
    await expect(page.getByText('Ninguna opción alcanzó la mayoría')).toBeVisible()
    await expect(page.getByRole('list', { name: 'Resultados por opción' })).toContainText('Seguridad Andina')
  })

  test('el detalle de una votación reservada pasa por el aviso de auditoría', async ({ page }) => {
    await abrir(page, `resultados/${vid(4004)}?pregunta=${vid(6004)}`)
    await expect(page.getByText('Votación reservada: solo se publican los totales.', { exact: false })).toBeVisible()
    await expect(page.getByText('No aprobada')).toBeVisible()
    await page.getByRole('button', { name: 'Ver el detalle por bien' }).click()
    await page.getByRole('dialog', { name: 'Consulta registrada en la auditoría' }).getByRole('button', { name: 'Ver de todos modos' }).click()
    await expect(page.getByRole('table', { name: 'Votos por bien' })).toBeVisible()
  })

  test('la proyección muestra el quórum y la votación abierta', async ({ page }) => {
    await abrir(page, `proyeccion/${vid(4004)}`)
    await expect(page.getByRole('heading', { name: 'Asamblea ordinaria de mitad de año' })).toBeVisible()
    await expect(page.getByRole('meter', { name: 'Quórum por coeficiente' })).toBeVisible()
    await expect(page.getByRole('heading', { name: /Votación abierta/ })).toContainText('¿Aprueba los estados financieros de 2026?')
  })

  test('el acta se genera, se firma, se aprueba y se publica', async ({ page }) => {
    await abrir(page, `acta/${vid(4007)}`)
    await expect(page.getByRole('table', { name: 'Asistentes del acta' })).toBeVisible()
    await page.getByRole('button', { name: 'Generar el acta (PDF)' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Acta generada en PDF' })).toBeVisible()
    await page.getByLabel('Adjuntar archivos').setInputFiles({ name: 'acta-firmada.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 demo') })
    await page.getByRole('button', { name: 'Ligar el acta firmada' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Acta firmada ligada' })).toBeVisible()
    await page.getByRole('button', { name: 'Aprobar el acta' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Acta aprobada' })).toBeVisible()
    await page.getByRole('button', { name: 'Publicar en el libro de actas' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Acta publicada' })).toBeVisible()
  })

  test('los reportes muestran la asistencia y los votos por canal', async ({ page }) => {
    await abrir(page, `reportes/${vid(4007)}`)
    await expect(page.getByRole('table', { name: 'Asistencia' })).toBeVisible()
    await page.getByRole('link', { name: 'Votos por canal' }).click()
    await expect(page.getByRole('list', { name: 'Participación por pregunta' })).toContainText('Mesa: 22')
    await page.getByRole('link', { name: 'Costo de WhatsApp' }).click()
    await expect(page.getByText('$ 2.380,00 COP')).toBeVisible()
  })

  test('cada asamblea del listado se gestiona con los iconos de su estado', async ({ page }) => {
    await abrir(page, '')
    await expect(page.getByRole('heading', { name: 'Asambleas', level: 1 })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Asambleas: en curso' })).toContainText('Asamblea ordinaria de mitad de año')
    await expect(page.getByRole('list', { name: 'Asambleas: anteriores' })).toContainText('Asamblea ordinaria 2025')

    const gestion = page.getByRole('navigation', { name: 'Gestión de «Asamblea extraordinaria: fachada»' })
    await expect(gestion.getByRole('link', { name: 'Mesa de registro' })).toHaveCount(0)
    await gestion.getByRole('link', { name: 'Convocatoria y reenvío' }).click()
    await expect(page.getByRole('list', { name: 'Constancias de envío' })).toContainText('Leído')
    await page.getByRole('button', { name: 'Reenviar la convocatoria' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Reenviada:' })).toBeVisible()

    await page.getByRole('navigation', { name: 'Ruta' }).getByRole('link', { name: 'Asambleas' }).click()
    const descarga = page.waitForEvent('download')
    await gestion.getByRole('button', { name: 'Planilla de firmas' }).click()
    expect((await descarga).suggestedFilename()).toBe('planilla-firmas.pdf')

    await gestion.getByRole('button', { name: 'Iniciar la asamblea' }).click()
    await expect(page.getByRole('meter', { name: 'Quórum por coeficiente' })).toBeVisible()
    await page.getByRole('button', { name: 'Registrar el quórum para el acta' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Quórum registrado para el acta' })).toBeVisible()
  })
})
