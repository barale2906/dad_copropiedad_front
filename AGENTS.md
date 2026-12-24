# AGENTS.md — dad_copropiedad_front

**Fuente única de verdad** de las pautas de desarrollo de este repositorio, sin importar quién o qué
genere el código: personas, Claude Code, Cursor, VS Code (Copilot), opencode, Codex o la terminal.
Los demás archivos de reglas (`CLAUDE.md`, `.cursor/rules/*.mdc`, `.github/copilot-instructions.md`,
`.claude/skills/*`) solo **remiten a este documento**; no duplican reglas.

Frontend web de **DAD Copropiedad** (DAD AI & SYSTEMS): administración de propiedad horizontal y
de empresas, multi-entidad. Consume el backend `dad_copropiedad_back` (Rust) por su contrato
OpenAPI. La navegación es una **maqueta 3D genérica** (conjunto para PH, oficina para empresas)
con estética de menú de videojuego futurista; los módulos de trabajo diario son vistas planas.

> ### Premisa de mantenimiento (obligatoria)
> Este documento se actualiza **en el mismo commit** cada vez que se incorpore o retire una
> tecnología, dependencia relevante, herramienta, patrón o convención. Como mínimo: §4
> Tecnologías, §14 Comandos y las convenciones afectadas. Un cambio que introduce tecnología sin
> actualizar este archivo **no está terminado**. Si una regla entra en conflicto con lo que pide
> una tarea, se señala el conflicto en lugar de ignorar la regla.

---

## 1. Principios de calidad

Todo código debe ser **profesional, limpio, reutilizable y escalable**.

| Principio | Qué significa aquí |
|---|---|
| Profesional | Tipado estricto de punta a punta (contrato → store → vista), errores manejados y mostrados al usuario, estados de carga, vacío y error en cada pantalla, accesible y responsive desde el primer commit. |
| Limpio | Nombres expresivos en español, funciones y componentes con **una responsabilidad**, sin código muerto ni comentarios obsoletos, sin `any`, ESLint y Prettier sin advertencias. Un componente que pasa de ~250 líneas de `<script>` o mezcla responsabilidades se divide. |
| Reutilizable | **Buscar lo existente antes de escribir** (§3). Lo visual va en `src/hud/`, la lógica sin estado en funciones puras, la lógica con estado en composables (`useX`) o stores. Nada se copia entre vistas: se extrae. |
| Escalable | Capas con dependencias en un solo sentido (§2); módulos aislados en `src/modulos/<seccion>/` y cargados en diferido; un solo mapa de navegación (`mapa-modulos.ts`); datos por contrato tipado; sin estado global fuera de Pinia. |
| Liviano | Presupuesto de peso verificado en cada build (§7). Toda dependencia nueva se justifica por su costo en KB. |
| Reproducible | Todo en Docker, versiones exactas, `package-lock.json` versionado, configuración por `config.json` en tiempo de ejecución. |
| Simple | La solución más simple que cumpla (YAGNI). Sin abstracciones, librerías ni capas "por si acaso". |

Principios de diseño:
- **SOLID adaptado a Vue:** componentes pequeños con una responsabilidad; props de entrada y
  eventos de salida (sin mutar props); depender de composables o stores, no de detalles.
- **DRY con la regla de tres:** a la segunda repetición se anota, a la tercera se extrae. No
  abstraer antes.
- **Composición antes que herencia o configuración gigante:** slots y composables en lugar de
  componentes con decenas de props booleanas.
- **Estados inválidos imposibles:** uniones discriminadas (`'cargando' | 'listo' | 'error'`) en
  lugar de varios booleanos sueltos; tipos del contrato en lugar de `string`.
- **Funciones puras para la lógica** (fáciles de probar) y componentes delgados que solo la usan.

## 2. Arquitectura

SPA con Vue 3. Capas y quién puede importar a quién (la flecha indica "puede usar"):

```
pantallas/ ─┐
modulos/  ──┼──► composables/ ──► stores/ ──► api/ ──► (backend)
            ├──► hud/  (componentes visuales, sin lógica de negocio) ──► formato/
            ├──► formato/ (funciones puras de formato)
            └──► escena/ (solo vía defineAsyncComponent o datos sin three.js)
app/ (arranque y router) ──► todo lo anterior
```

| Carpeta | Responsabilidad | No puede |
|---|---|---|
| `src/app/` | Arranque, router, guardas, `config.json` | Tener lógica de pantallas |
| `src/api/` | Cliente HTTP tipado, tokens, errores, tipos del contrato | Importar Vue, stores o vistas |
| `src/stores/` | Estado compartido (sesión, entidad activa, preferencias, cuenta) | Importar componentes |
| `src/composables/` | Lógica con estado que reutilizan los módulos (`useAccion`, `useListado`, `useRefresco`, `useReordenar`) y reglas puras comunes | Importar componentes |
| `src/formato/` | Funciones puras de formato y de tiempo: fechas en la zona de la entidad, horarios, franjas, montos y coeficientes | Importar Vue, stores, API o componentes |
| `src/hud/` | Sistema visual: tokens, estilos base, componentes `Hud*` | Llamar a la API o leer stores de negocio |
| `src/escena/` | Motor 3D, piezas, plantillas, calidad, `mapa-modulos.ts` | Importar stores, router o vistas (recibe todo por props/opciones) |
| `src/pantallas/` | Pantallas transversales y su navegación | Contener lógica de un módulo funcional |
| `src/modulos/<seccion>/` | Un módulo funcional (vistas, componentes, store y API propios) | Importar de otro módulo (lo compartido sube a `hud/`, `stores/` o `api/`) |
| `src/mocks/` | Backend simulado del modo demo y de las pruebas | Usarse fuera del modo demo o de las pruebas |

Reglas:
- **Nada fuera de `src/escena/` importa `three`.** Los componentes 3D se cargan con
  `defineAsyncComponent` para que three.js quede en su propio chunk. Los datos de zonas que
  necesitan las vistas viven en `escena/plantillas/zonas.ts`, sin three.js.
- **El 3D es solo navegación:** toda función debe poder alcanzarse sin la maqueta (menú alterno).
- Las rutas de los módulos se cargan en diferido (`component: () => import(...)`).

## 3. Flujo obligatorio para nueva funcionalidad

1. **Entender** el requisito: qué pantalla, qué endpoint del contrato, qué permisos y módulo.
   Si hay ambigüedad de negocio, preguntar.
2. **Buscar qué reutilizar antes de escribir código nuevo** (obligatorio). Revisar al menos el
   [inventario](#inventario-de-piezas-reutilizables) y buscar:
   `grep -rn "<concepto>" src` (y en `src/api/esquema.d.ts` el esquema o la ruta del backend).
   - Si existe algo que cumple: **usarlo**.
   - Si existe algo parecido: **extenderlo** sin romper a sus usuarios actuales (prop opcional,
     slot, variante, parámetro con valor por defecto) y ajustar sus pruebas.
   - Si se crea algo nuevo: ubicarlo en la capa correcta (§2) para que otros lo reutilicen.
   - En el resumen del cambio, **decir qué se reutilizó o extendió** y justificar lo nuevo.
3. **Diseñar**: tipos desde el contrato → función pura o composable → store si el estado se
   comparte → componentes → vista y ruta → entrada en `mapa-modulos.ts` si es navegable.
4. **Escribir las pruebas junto con el código** (§10).
5. **Documentar** (§12).
6. **Verificar**: `make verificar` y, si cambió una pantalla o un flujo, `make e2e`.
7. Cumplir la [definición de terminado](#13-definición-de-terminado).

### Inventario de piezas reutilizables

Se mantiene al día: quien crea una pieza reutilizable la agrega aquí.

| Necesito… | Usar | Dónde |
|---|---|---|
| Llamar a la API | `exigir(api().GET/POST(...))` (tipado, lanza `ErrorApi`) | `src/api/cliente.ts` |
| Reintentar un POST sin duplicar | `idempotencia()` → cabecera `Idempotency-Key` | `src/api/cliente.ts` |
| Tipos del backend | `Modulo`, `Permiso`, `EntidadDeLaCuenta`, `Capacidades`… | `src/api/tipos.ts` (alias de `esquema.d.ts`) |
| Mostrar un error | `mensajeDeError(e)` | `src/api/errores.ts` |
| Ejecutar una acción (idempotencia, errores por código, 429) | `useAccion((clave, …) => …, { alConflicto, alExito })`; `ejecutar()` → `{ ok, valor }` | `src/composables/useAccion.ts` |
| Botones por estado del recurso / cuatro ojos | `accionesPermitidas(estado, mapa)`, `puedeAprobar(autores, cuentaId)` | `src/composables/reglas.ts` |
| Fechas en la zona de la entidad | `fecha`, `fechaHora`, `hora`, `aUtc` (con `useEntidad().zonaHoraria`); fechas de calendario `YYYY-MM-DD`: `fechaCalendario`, `hoyEn(zona)`, `sumarDias`; `horaEn`, `diaSemana`; `aLocal(utc, zona)` para llenar un `datetime-local` (lo inverso de `aUtc`) | `src/formato/fechas.ts` |
| Saber si dos celulares son el mismo (con o sin indicativo) | `mismoCelular(a, b)` | `src/formato/celular.ts` |
| Montos, porcentajes, coeficientes, sumas | `moneda`, `porcentaje`, `coeficiente`, `sumar`, `restar`, `comparar`, `porcentajeDe`, `proporcion` (qué % es una parte de un total), `leerDecimal` | `src/formato/decimales.ts` |
| Orden natural de códigos de bienes (`T1-1101` … `T1-1908` antes de `T1-11001`; letras antes que números; igual que `clave_natural` del backend) | `compararCodigos(a, b)`, `claveCodigo(c)`; nunca `localeCompare` ni `<` para ordenar códigos | `src/formato/codigos.ts` |
| Imprimir rótulos Code 128 (solo números, **sin prefijo**; ejemplares por pregunta y cuántos por línea, hasta 6; funciona desde la convocatoria) | `<ImprimirRotulos v-model:abierto entidad-id reunion-id>`; `copiasSugeridas`, `problemaRotulos` | `src/modulos/asambleas/componentes/ImprimirRotulos.vue`, `reglas.ts` |
| Reordenar una lista arrastrando (HTML5, sin librerías) con «Subir»/«Bajar» como alternativa de teclado y táctil; lo que no se puede mover (un punto ya tratado, una pregunta abierta) conserva su lugar | `useReordenar(() => items, { puedeMover, guardar })` → `visibles`, `alArrastrar/alPasar/alSoltar/alTerminar`, `subir/bajar`; puras `moverId`, `aplicarOrden`; estilos `.arrastrando`, `.sobre`, `.asa` en `asambleas.css`. Lo usan el orden del día (`OrdenDelDia`, también al conducir) y las preguntas (`PreguntasReunion`); guardan con `reordenarPuntos` / `reordenarPreguntas` | `src/composables/useReordenar.ts` |
| Segunda convocatoria (art. 41) revisable: fecha, hora y lugar propuestos, editables, y envío con un clic | `<SegundaConvocatoria v-model:abierto entidad-id reunion-id modalidad @convocada>`; `proponerSegunda` (no crea nada) y `segundaConvocatoria(…, datos)` | `src/modulos/asambleas/componentes/SegundaConvocatoria.vue` |
| Cerrar o reabrir el registro de la mesa y autorizar ingresos tardíos: siempre pregunta **quién autoriza** (y un comentario opcional), porque la mesa la opera un tercero que no autoriza; muestra las reaperturas hechas | `<CierreRegistro v-model:autorizacion entidad-id reunion-id :cerrado-en @cambio>`; la autorización (`AutorizacionRegistro \| null`) baja como `autorizacion-tardio` a `BuscadorMesa`, `ListaAsistentes` y `RegistrosPorValidar`; `transicionReunion(…, 'reabrir_registro', undefined, autorizacion)`, `autorizacionesRegistro` | `src/modulos/asambleas/componentes/CierreRegistro.vue` |
| Corregir los datos de un registro adelantado pendiente antes de aprobarlo (nombre, documento, celular, correo) | `<CorregirRegistro v-model:abierto entidad-id reunion-id :fila @corregido>` (botón «Corregir datos» en la lista de `RegistrosPorValidar`, en el resultado de la búsqueda de `BuscadorMesa` y en el diálogo del poder; la mesa lo abre con `registrosRef.corregirPorId`); `corregirAutorregistro` | `src/modulos/asambleas/componentes/CorregirRegistro.vue` |
| Agregar más inmuebles a un asistente ya registrado (propios o con poder; sigue siendo un solo asistente; solo con el registro abierto: `registro-cerrado` oculta el botón). También es la salida cuando el celular digitado ya es de otro asistente (409 `telefono_en_uso`): `BuscadorMesa` ofrece «Agregar <código> a <nombre>» y abre el diálogo con ese inmueble buscado | `<AgregarBienAsistente v-model:abierto entidad-id reunion-id :asistente :exige-soporte :codigo @agregado>`; botón «Agregar inmueble» de `ListaAsistentes` (`abrirAgregar(id, codigo)`) | `src/modulos/asambleas/componentes/AgregarBienAsistente.vue`, `ListaAsistentes.vue` |
| Generar UUID (también en HTTP) | `uuid()` | `src/api/uuid.ts` |
| Enlace de la página de registro de remotos (sin token) | `enlaceRegistroAsamblea(entidadId, reunionId)` | `src/api/enlaces.ts` |
| Enlace público sin sesión (papeleta, directorio, pantalla del lobby, comercio; token en `#t=`, acuerdo A1) | `enlacePublico(tipo, entidadId \| null, token)` | `src/api/enlaces.ts` |
| Credencial de una página pública (token del fragmento, solo en memoria, borrado de la barra) | `tomarCredencial(tipo, { conservar })`, `credencial`, `cabeceraDe(tipo)`, `olvidarCredencial`; el cliente no agrega la sesión a esas peticiones | `src/api/credencial-externa.ts` |
| Llamadas de las páginas públicas | `papeleta`, `ingresoPapeleta`, `salidaPapeleta`, `votarPapeleta`, `directorioPublico`, `cartelera`, `redimirCupon`, `verificarCertificado`, `reciboConvocatoria` / `confirmarReciboConvocatoria` (enlace del correo de la convocatoria, `X-Recibo`; abrir no confirma, el botón sí; el enlace lo arma el backend); `fichaRegistro` / `autorregistrar` / `estadoAutorregistro` (página pública `/registro-asamblea/:copropiedadId/:reunionId` de los asistentes remotos: sin token, el código del inmueble es la credencial; queda pendiente de la mesa y, aprobado, la consulta entrega una papeleta nueva); `enlaceNoValido(e)` | `src/api/publico.ts` |
| Página pública (sin sesión ni maqueta) | ruta con `meta.externa`; `<MarcoPublico titulo subtitulo ancho>`, `<EnlaceNoValido quien>` | `src/app/router.ts`, `src/pantallas/publicas/` |
| Autorización de publicidad de la persona (ver, aceptar la política vigente, retirar) | `autorizacionPublicidad`, `autorizarPublicidad(id, version)`, `retirarPublicidad` | `src/api/publicidad.ts` |
| Listar, subir, abrir y descargar archivos | `listarArchivos(entidadId, despues, filtros)` (con `useListado`), `subirArchivo`, `abrirArchivo` (enlace firmado justo antes), `descargar(api().GET(…, { parseAs: 'blob' }))` → nombre y `sha256`; `recibirArchivo(…)` → `{ blob, nombre, sha256 }` sin guardarlo (para mostrarlo), `guardarBlob`, `aBase64` | `src/api/archivos.ts` |
| Sesión, login, 2FA, cierre, definir contraseña | `useSesion()` (`definirContrasena`, `recuperarContrasena`) | `src/stores/sesion.ts` |
| Cuenta de la persona (perfil, 2FA, sesiones, dispositivos, permisos de plataforma) | `useCuenta()`: `asegurar`, `id`, `permisosPlataforma`, `segundoFactorActivo` | `src/stores/cuenta.ts` |
| Entidad activa, ¿es PH?, permisos, módulos, roles, modo soporte, zona horaria | `useEntidad()`: `esPH`, `modoSoporte`, `suspendida`, `soloVinculo`, `zonaHoraria`, `ficha`, `tieneModulo`, `tienePermiso`, `tieneRol`, `refrescar` | `src/stores/entidad.ts` |
| Preferencias del navegador | `usePreferencias()` (vista, calidad 3D, `turnoAlEntrar` en un equipo de portería, `papeletaEnMesa`: mostrar o no la papeleta QR al registrar, apagada por omisión) | `src/stores/preferencias.ts` |
| Navegar con teclado una lista de resultados con acciones (del campo a la primera fila con Flecha abajo o Intro; Arriba/Abajo entre filas, Izquierda/Derecha entre acciones, Escape al campo) | `teclaEnCampo`, `teclaEnLista` | `src/composables/navegacionFilas.ts` (la usa `BuscadorMesa`) |
| Bienes privados de la PH (propios, residencias, buscar por código, código por id en paralelo) | `useBienes()`: `asegurarPropios`, `asegurarResidencias`, `asegurarMisBienes` (titular o residente: para reservar, visitas, PQRS), `buscar`, `resolver(ids)`, `codigo(id)`, `recordar` | `src/stores/bienes.ts` |
| Elegir un bien privado (propios y búsqueda con retardo) | `<SelectorBien v-model propios buscar codigo-elegido>` (alimentado por `useBienes`) | `src/hud/componentes/SelectorBien.vue` |
| Comunicados sin leer (aviso de la barra superior) | `useComunicadosPendientes()`: `cantidad`, `aplica()`, `actualizar()`; `<AvisoComunicados>` ya está en `BarraSuperior` | `src/stores/comunicados.ts`, `src/pantallas/componentes/AvisoComunicados.vue` |
| Calificación en estrellas (mostrar «4,5 de 5» / elegir de 1 a 5) | `<CalificacionEstrellas valor resenas>`, `<ElegirCalificacion v-model etiqueta error>` (radios nativos; también en «Mis PQRS») | `src/hud/componentes/CalificacionEstrellas.vue`, `src/hud/componentes/ElegirCalificacion.vue` |
| Tarjeta de un comercio del directorio (categoría, calificación, distancia, contacto seguro) | `<TarjetaAnunciante ficha categoria a nivel completa @contacto>` (reutilizable en el directorio público, plan 16) | `src/hud/componentes/TarjetaAnunciante.vue` |
| Enlaces de contacto validados y distancia | `enlaceTelefono`, `enlaceWhatsapp(numero, texto)`, `enlaceCorreo`, `enlaceSeguro(url)` (solo `http(s)`), `distanciaLegible`, `calificacionLegible` | `src/formato/directorio.ts` |
| Tarjeta de resumen para tableros | `<TarjetaResumen titulo valor detalle tono a cargando>` (slot `icono`) | `src/hud/componentes/TarjetaResumen.vue` |
| Firma en pantalla (dedo, mouse o lápiz → PNG Base64) | `<CapturaFirma v-model etiqueta>` | `src/hud/componentes/CapturaFirma.vue` |
| Foto con la cámara (respaldo `<input capture>`) → Base64 | `<CapturaFoto v-model etiqueta>` | `src/hud/componentes/CapturaFoto.vue` |
| Leer un QR o un Code 128 (lector físico/teclado y cámara con `BarcodeDetector`, sin librerías) | `<LectorQr etiqueta cargando formatos ayuda @leido>` (`formatos: ['code_128']` para los rótulos) | `src/hud/componentes/LectorQr.vue` |
| Buscar y elegir una persona (búsqueda con retardo, genérico) | `<SelectorPersona buscar etiqueta @elegir>`; búsqueda en la PH: `buscarPersonas(copropiedadId, q, despues, limite)` | `src/hud/componentes/SelectorPersona.vue`, `src/api/personas.ts` |
| Textos del control de acceso y opciones de un selector | `TIPO_VISITA`, `TIPO_PAQUETE`, `opcionesDe(textos)` | `src/composables/textos-acceso.ts` |
| Medidor de quórum (coeficiente con umbral, unidades, asistentes) | `<MedidorQuorum porcentaje-coeficiente unidades-presentes unidades-total asistentes hay-quorum umbral grande>` (si hay quórum lo dice el backend) | `src/hud/componentes/MedidorQuorum.vue` |
| Gestión de una asamblea según su estado (iconos del listado y del detalle) | `<PasosReunion entidad-id reunion @cambio>`; qué pasos hay: `pasosReunion(reunion, permisos)` y `grupoReunion(estado)` | `src/modulos/asambleas/componentes/PasosReunion.vue`, `src/modulos/asambleas/reglas.ts` |
| Sección que abre directo una pantalla (sin tarjetas) y entrar a un cliente desde la plataforma | `inicio` de la sección en `mapa-modulos` (las demás acciones, `OCULTA`); `useEntidad().entrar(id)` seguido de `useSesion().entrarDesdeOperacion(origen)` para ofrecer la vuelta | `src/escena/mapa-modulos.ts`, `src/stores/entidad.ts` |
| Pasos de un asistente | `<HudPasos pasos actual libre etiqueta @ir>` | `src/hud/componentes/HudPasos.vue` |
| Escrutinio de una votación (decisión, barras por opción en la base de cómputo y la otra, cupos, participación; reservada y parcial) | `<EscrutinioPregunta escrutinio reservada abierta grande etiqueta>`; `textoDecision`, `cuposDe`, `participacion` (tipos `Escrutinio`, `DatosActa` del contrato) | `src/hud/componentes/EscrutinioPregunta.vue`, `src/formato/escrutinio.ts` |
| Tablero en vivo de una asamblea (WebSocket que reemplaza el tablero, consulta periódica mientras reconecta o en el demo) | `useTableroEnVivo(() => entidadId, () => reunionId)` → `tablero`, `estado`, `conexion`, `enVivo`, `recargar`; `aplicarTablero`, `TEXTO_CONEXION` | `src/modulos/asambleas/useTableroEnVivo.ts` (subir a una capa compartida con el plan 16) |
| Plan de cuentas, centros de costo y tipos de comprobante de la entidad (cualquier módulo contable) | `usePlanCuentas()`: `asegurar`, `recargar`, `cuentas`, `imputables`, `porId`, `porCodigo`, `centros`, `centroPorId`, `tipos`; API: `cuentasContables`, `centrosCosto`, `tiposComprobante` | `src/stores/plan-cuentas.ts`, `src/api/contabilidad.ts` |
| Elegir una cuenta contable (combobox por código o nombre, teclado y F2) | `<SelectorCuenta v-model opciones etiqueta etiqueta-oculta error @elegido>` (opciones: `usePlanCuentas().imputables`) | `src/hud/componentes/SelectorCuenta.vue` |
| Elegir un tercero y **crearlo en línea** (datos fiscales incluidos) | `<SelectorTercero v-model buscar crear etiqueta opcional>` con `useBuscarTerceros(entidadId)` → `buscar`, `crearSiPuede` (solo con `terceros.gestionar`), `opcionTercero(t)` | `src/hud/componentes/SelectorTercero.vue`, `src/composables/useBuscarTerceros.ts` |
| Formulario de un tercero (identidad con dígito de verificación y datos fiscales; solo fiscales al editar) | `<FormularioTercero tercero nombre-inicial cargando error @crear @fiscal @cancelar>`; API `crearTercero`, `guardarDatosFiscales` | `src/hud/componentes/FormularioTercero.vue`, `src/api/terceros.ts` |
| Textos tributarios y NIT | `TIPO_DOCUMENTO`, `TIPO_PERSONA`, `REGIMEN_IVA`, `RESPONSABILIDAD`, `CANAL_FACTURACION`, `digitoVerificacion(nit)`, `documentoLegible(doc, tipo)` | `src/formato/tributario.ts` |
| Perfil tributario vigente y aviso «sin perfil confirmado» (facturación, contabilidad, tributario) | `usePerfilTributario()`: `asegurar`, `recargar`, `vigente`, `borrador`, `sinConfirmar` | `src/stores/perfil-tributario.ts`, `src/api/tributario.ts` |
| Buscar un tercero (nombre o documento) | `buscarTerceros(entidadId, texto)` con `<SelectorPersona :buscar>` | `src/api/contabilidad.ts` |
| Nombres de los terceros (las respuestas solo traen `persona_id`) | `useTercerosConocidos()`: `recordar(lista)`, `resolver(entidadId, ids)` (pide los que faltan, una vez por tercero), `nombre(id, porDefecto)` | `src/stores/terceros.ts` |
| Saldo de una cuenta contable a una fecha | `saldoDeCuenta(entidadId, codigo, hasta)` | `src/api/contabilidad.ts` |
| Relacionar las columnas de un archivo con los campos esperados (extractos, planillas) | `<MapeoColumnas v-model campos columnas etiqueta>` (sin encabezados, pide escribir el nombre; avisa columnas repetidas) | `src/hud/componentes/MapeoColumnas.vue` |
| Producto exacto de decimales | `multiplicar(a, b)` | `src/formato/decimales.ts` |
| Número sin unidad con coma decimal («4,5», «1.250») | `numero(texto, decimales)` | `src/formato/decimales.ts` |
| Fecha «de hoy» del backend simulado (zona de la entidad, no UTC) | `fechaDemo(dias)`, `ZONA_DEMO` | `src/mocks/http.ts` |
| Hilo de mensajes (tickets, chat, reseñas) con notas internas marcadas | `<HiloMensajes mensajes etiqueta vacio>` (cada mensaje: `autor`, `hora` ya formateada, `propio`, `interno`; slot `pie` por mensaje: calificación, «Reportar») | `src/hud/componentes/HiloMensajes.vue` |
| Plazo con semáforo (vencido / por vencer / a tiempo) y ventana de 24 h de WhatsApp | `<SemaforoVencimiento vence-en vencido>`; `semaforoVencimiento`, `ventanaRestante`, `lapso` | `src/hud/componentes/SemaforoVencimiento.vue`, `src/formato/vencimiento.ts` |
| Audiencia de un mensaje masivo (todos, propietarios, residentes, torres, roles, bienes) | `<SelectorAudiencia v-model agrupaciones roles buscar-bien codigos error>` | `src/hud/componentes/SelectorAudiencia.vue` |
| Subir adjuntos de un formulario (con error legible) | `useAdjuntos(entidadId, clasificacion)` → `adjuntos`, `subiendo`, `error`, `subir`, `abrir`, `quitar`, `limpiar`, `ids()`; va con `<HudAdjuntos>` | `src/composables/useAdjuntos.ts` |
| Textos de PQRS compartidos | `TIPO_TICKET`, `PRIORIDAD_TICKET` | `src/composables/textos-gestion.ts` |
| QR para compartir (Web Share con imagen, WhatsApp de respaldo) | `<QrCompartir texto mensaje nombre-archivo>` | `src/hud/componentes/QrCompartir.vue` |
| Errores de una planilla importada | `<TablaErroresImportacion errores titulo>` | `src/hud/componentes/TablaErroresImportacion.vue` |
| Secciones, acciones y su estado (módulos «alguno de» / `requiereTodos`, módulo por acción, `soloPH`, acciones personales por `vinculo`; `oculta` = tiene ruta pero se abre desde otra pantalla y no sale en los menús) | `SECCIONES`, `estadoSeccion`, `estadoAccion`, `seccionContratada`, `accionesVisibles`, `TEXTO_ESTADO` | `src/escena/mapa-modulos.ts` |
| Zonas de la maqueta y rutas | `useNavegacion()`: `zonas`, `estadosZonas`, `secciones`, `sinSegundoFactor`, `rutaAccion`, `rutaMaqueta`; plantillas `conjunto`, `oficina` y `plataforma` (la oficina con el centro de operación) | `src/pantallas/navegacion.ts` |
| Nombre del tipo y del estado de una entidad, aviso si no está activa | `TIPO_ENTIDAD`, `ESTADO_ENTIDAD`, `avisoDeEstado()` | `src/formato/textos-entidad.ts` |
| Icono de una sección | `ICONOS[slug]`; iconos sueltos: `~icons/tabler/<nombre>` | `src/pantallas/iconos.ts` |
| Panel de vidrio HUD | `<HudPanel etiqueta resaltado>` | `src/hud/componentes/HudPanel.vue` |
| Botón (o enlace con `a`) | `<HudBoton a variante tipo cargando bloque>` | `src/hud/componentes/HudBoton.vue` |
| **Opciones de una fila** (listas y tablas): icono con texto debajo, mismo ancho en todas. Es la única forma de mostrarlas; `HudBoton` queda para formularios, diálogos y acciones de la pantalla | `<HudAccion icono="editar" a principal cargando deshabilitado>`; verbos, iconos y tonos en `ACCIONES` (un verbo nuevo se agrega ahí; un icono propio de una pantalla se pasa como componente) | `src/hud/componentes/HudAccion.vue`, `src/hud/acciones.ts` |
| Pantalla de carga | `<HudCarga mensaje>` (en `App.vue`, con `vigilarNavegacion(router)`) | `src/hud/componentes/HudCarga.vue`, `src/app/carga.ts` |
| Ilustraciones HUD (SVG, sin three.js) | `<IlustracionPerdido escenario>`, `<IlustracionConstruccion>` | `src/hud/ilustraciones/` |
| Página «no encontrado» | ruta `no-encontrado` (comodín); rutas de módulo inexistentes con `existeEnElMapa()` | `src/pantallas/NoEncontradoView.vue`, `src/app/router.ts` |
| Campo de formulario | `<HudCampo v-model etiqueta error ayuda multilinea al-salir etiqueta-oculta>` (slots `antes`/`despues`; `etiqueta-oculta`: solo para lectores, en celdas de tablas densas; igual en `HudSelector` y `HudCampoMonto`) | `src/hud/componentes/HudCampo.vue` |
| Lista desplegable | `<HudSelector v-model etiqueta opciones vacio error>` | `src/hud/componentes/HudSelector.vue` |
| Fecha / fecha y hora | `<HudFecha v-model etiqueta con-hora minimo maximo>` (convertir con `aUtc`) | `src/hud/componentes/HudFecha.vue` |
| Refresco periódico (solo con la pestaña visible) | `useRefresco(fn, { cada, alVolver })` | `src/composables/useRefresco.ts` |
| Tiempo real (WebSocket con token en subprotocolo) | `conectarEnVivo(url, { alMensaje, alEstado })` → `cerrar()` | `src/api/en-vivo.ts` |
| Monto (mostrar / escribir) | `<HudMonto valor>`, `<HudCampoMonto v-model etiqueta>` (modelo = texto decimal) | `src/hud/componentes/` |
| Listado por cursor (cargar más, recarga, filtros con retardo) | `useListado((despues, filtros) => …, { filtros, retardo })` → `filas`, `estado`, `hayMas`, `cargarMas`, `recargar` | `src/composables/useListado.ts` |
| Tabla (tarjetas en móvil), orden y selección | `<HudTabla filas columnas clave titulo orden seleccionable v-model:seleccion>` (slots `celda-<clave>`) | `src/hud/componentes/HudTabla.vue` |
| Fin del listado | `<HudCargarMas hay-mas cargando infinito @cargar>` | `src/hud/componentes/HudCargarMas.vue` |
| Barra de filtros con chips | `<HudFiltros activos @quitar @limpiar>` (slot: campos) | `src/hud/componentes/HudFiltros.vue` |
| Estado de un recurso | `<HudInsignia tono>` (`exito`, `aviso`, `peligro`, `info`, `neutro`) | `src/hud/componentes/HudInsignia.vue` |
| Cargando / vacío / error | `<HudEstado estado mensaje referencia @reintentar>` (slot: acción del vacío) | `src/hud/componentes/HudEstado.vue` |
| Diálogo modal | `<HudDialogo v-model:abierto titulo>` (slot `acciones`) | `src/hud/componentes/HudDialogo.vue` |
| Adjuntos (subir, abrir, quitar) | `<HudAdjuntos adjuntos acepta subiendo solo-lectura @subir @abrir @quitar>` | `src/hud/componentes/HudAdjuntos.vue` |
| Vista previa → confirmar | `<FlujoDosPasos v-model:paso accion bloqueado repetible @previsualizar @confirmar @reiniciar>` (`:repetible="false"` quita «Hacer otra») | `src/hud/componentes/FlujoDosPasos.vue` |
| Consulta sensible auditada | `<AvisoAuditado v-model:abierto que @confirmar>` | `src/hud/componentes/AvisoAuditado.vue` |
| Módulo no contratado / sin acceso / próximamente | `<ModuloNoDisponible estado seccion>` (contacto de `config.json`); `estadoAccion()` / `useNavegacion().estadoDeAccion()` | `src/pantallas/componentes/ModuloNoDisponible.vue` |
| Secreto que se muestra una vez | `<SecretoUnaVez valor etiqueta aviso>` | `src/hud/componentes/SecretoUnaVez.vue` |
| Código QR | `<HudCodigoQr texto descripcion>` | `src/hud/componentes/HudCodigoQr.vue` |
| Confirmar con motivo (anular, rechazar…) | `<ConfirmarConMotivo v-model:abierto titulo accion @confirmar>` | `src/hud/componentes/ConfirmarConMotivo.vue` |
| Nombre de quien tiene la sesión (selector y barra superior) | `<NombreUsuario>` | `src/pantallas/componentes/NombreUsuario.vue` |
| Barra superior de la entidad | `<BarraSuperior>` (slot para acciones) | `src/pantallas/componentes/BarraSuperior.vue` |
| Marco de módulo (menú lateral, migas, volver) | `ModuloView.vue` (base del marco de módulos) | `src/pantallas/ModuloView.vue` |
| Montar la vista real de una acción | registrar `'seccion/accion': () => import(…)` en `VISTAS_MODULOS` (sin registro: «en construcción»); el detalle llega en `route.params.id` | `src/app/vistas-modulos.ts`, `src/pantallas/vistas-modulo.ts` |
| Franjas para reservar (inicios posibles, duraciones, días, agrupar por día en la zona) | `iniciosPosibles`, `duraciones`, `textoDuracion`, `dias`, `porDia`, `sumarMinutos` | `src/formato/franjas.ts` |
| Calendario de franjas libres (elegir inicio o solo lectura) | `<CalendarioFranjas v-model dias franjas zona paso duracion solo-lectura>` | `src/hud/componentes/CalendarioFranjas.vue` |
| Pestañas por `?vista=` | `<HudPestanas pestanas etiqueta>` + `usePestana(PESTANAS)` | `src/hud/componentes/HudPestanas.vue`, `src/composables/usePestana.ts` |
| Horario semanal con excepciones (editar, validar, resumir) | `<EditorHorario v-model>`; `validarHorario`, `normalizarHorario`, `resumirHorario`, `DIAS` | `src/hud/componentes/EditorHorario.vue`, `src/formato/horario.ts` |
| Buscar una cuenta (usuario o correo exactos) / una persona de la PH | `<BuscarCuenta entidad-id @encontrada>`, `<BuscarPersona copropiedad-id @elegir>` (sobre `SelectorPersona`) | `src/modulos/entidad/componentes/` |
| Matriz de permisos de un rol (por módulo, búsqueda, «todos», no otorgables); crear un rol | `<MatrizPermisos v-model grupos solo-lectura puede-otorgar>`, `<FormularioRol roles puede-otorgar base>` con `agruparPermisos(catalogo, ambito)` (`copropiedad` o `plataforma`), `etiquetaPermiso`, `diferencia`, `noOtorgables` | `src/hud/componentes/MatrizPermisos.vue`, `src/hud/componentes/FormularioRol.vue`, `src/formato/permisos.ts` |
| Usuarios, roles y asignaciones de una entidad (su administrador o la plataforma) | `listarUsuarios`, `crearUsuario`, `consultarUsuario`, `editarUsuario` (lo editable lo dicen `puede_cambiar_*`; en la empresa principal se edita por la ruta de plataforma: `destinoEdicion` de `useDetalleUsuario`, `useEntidad().esPlataforma`), `reenviarCodigo`, `listarRoles`, `asignacionesDe`, `asignarRol`, `quitarAsignacion`, `catalogoPermisos`, `crearRol`, `cambiarPermisos`; el destino es el id (`/entidades/{id}`) o `{ plataforma: id }` (`/plataforma/entidades/{id}`) | `src/api/usuarios.ts` |
| Crear un usuario con su rol; detalle (editar sus datos, quitar roles, reenviar código) | `<FormularioUsuario roles @enviar>`; `<DetalleUsuario usuario detalle puede-asignar>` (usa `<EdicionUsuario>` y `cambiosDe`) con `useDetalleUsuario(destino, roles, alCambio)` (`abrir(usuario)`); textos: `estadoDeUsuario`, `nombresDeRoles`, `asignacionesVigentes` | `src/hud/componentes/`, `src/composables/useDetalleUsuario.ts`, `src/formato/usuarios.ts` |
| Textos de organizaciones y NIT | `TIPO_ORGANIZACION`, `NATURALEZA`, `normalizarNit`, `tiposConocidos` | `src/formato/organizaciones.ts` |
| Recurso opcional: el 404 es «no existe» | `siExiste(exigir(api().GET(…)))` → `null` | `src/api/cliente.ts` |
| Consola de la plataforma: permisos de plataforma, nombre de un cliente, un cliente por id y roles de plataforma de una cuenta | `usePermisosPlataforma().puede(p)` (permisos de `GET /yo`, no de la entidad); `useClientes()`: `asegurar`, `porId`, `nombre`, `opciones`, `actualizar`; `entidadPlataforma(id)` (`null` si no existe), `listarEntidades(despues, { q, tipo, estado })` (filtros en el backend), `asignacionesPlataforma(cuentaId)` (historial; vigentes con `vigente()` de `formato/usuarios`) | `src/modulos/plataforma/store.ts`, `src/modulos/plataforma/api-clientes.ts` |
| Alta de empresa y designar la entidad de la plataforma (consola y primer arranque) | `altaEmpresa`, `designarPropia`; primer arranque: `<ConfigurarPlataforma>` en el selector de entidad (superusuario sin entidad de la plataforma); `useSesion().recargarEntidades()` | `src/api/plataforma.ts`, `src/pantallas/componentes/ConfigurarPlataforma.vue` |
| Franja «Modo soporte · solo lectura» | `<FranjaSoporte>` (ya está en la maqueta y en el marco de módulos); entrar como soporte: `useSesion().agregarSoporte(entidad)` | `src/pantallas/componentes/FranjaSoporte.vue`, `src/stores/sesion.ts` |
| Sección exclusiva de la plataforma (permisos de `GET /yo`) | `Seccion.plataforma`; `Consulta.esPlataforma`, `tienePermisoPlataforma`. El segundo factor lo exige el backend (403 `segundo_factor_requerido`, según su configuración): el frontend no pone candado | `src/escena/mapa-modulos.ts`, `src/pantallas/navegacion.ts` |
| Textos de la publicidad (formato de una pieza) | `FORMATO_PIEZA` | `src/composables/textos-publicidad.ts` |
| Lienzo 3D | `<EscenaCanvas plantilla perfil estados enfocada holgura>` (siempre asíncrono) | `src/escena/EscenaCanvas.vue` |
| Nivel de calidad 3D / movimiento reducido | `perfil()`, `soportaWebGL()`, `movimientoReducido()` | `src/escena/calidad.ts` |
| Piezas 3D | `Kit` (`caja`, `losa`, `cilindro_`, `cono_`) y `torre`, `edificio`, `arbol`, `carro`, `escritorio` | `src/escena/piezas.ts` |
| Fondo ambiental HUD | clase `.fondo-hud` en un elemento vacío aparte (es una capa fija detrás de todo; no envuelve contenido); rótulos: `.rotulo`; texto oculto accesible: `.solo-lector` |
| Estado de cuenta de un bien de la cartera (saldo, vencido, anticipos, obligaciones y pagos) | `<EstadoCuenta estado solo-pendientes>` (slot `acciones` por obligación, p. ej. nota crédito); reutilizable en «Mi cartera» | `src/hud/componentes/EstadoCuenta.vue` |
| Cartera por edades (corriente a más de 90 días, con total) | `<TablaEdades filas total titulo encabezado>` (filas `FilaEdades`; slot `nombre` para enlazar); reutilizable en la cartera de clientes | `src/hud/componentes/TablaEdades.vue` |
| Ver un PDF dentro de la app (visor del navegador, «Descargar» y «Abrir en otra pestaña») | `<VisorPdf archivo titulo alto @descargar>` (recibe el `Blob`; no llama a la API) | `src/hud/componentes/VisorPdf.vue` |
| Textos de la nómina (contratos, novedades y su medida, conceptos, administradoras, parámetros laborales) | `TIPO_CONTRATO`, `TIPO_NOVEDAD`, `CONCEPTO_NOMINA`, `CLASE_LINEA`, `PARAMETRO_LABORAL`, `TIPO_ADMINISTRADORA`, `ESTADO_PERIODO`…; `medidaDe(tipo)`, `esDominical`, `esSensible`, `esDomingo`, `textoPeriodo(p)` | `src/formato/nomina.ts` |
| «Mi nómina» (desprendibles de la persona en todas sus entidades, certificado laboral) | `misDesprendibles()`, `miDesprendible(entidad, liquidacion)`, `miCertificadoLaboral(entidad)`; sección `<SeccionMiNomina>` de Mi cuenta (solo si hay desprendibles) | `src/api/nomina.ts`, `src/pantallas/cuenta/SeccionMiNomina.vue` |
| Acción del menú que aún no existe en el backend | `proximamente: true` en la acción (se lista y abre «Próximamente»); `estadoAccion()` lo devuelve | `src/escena/mapa-modulos.ts` |
| Estilos comunes de las vistas de un módulo (encabezado, filtros, listas, datos, avisos, cifras) | `<style scoped src="@/hud/estilos/modulo.css">` (tesorería, tributario, facturación) | `src/hud/estilos/modulo.css` |
| Número de una factura de venta o de un documento electrónico | `numeroFacturaVenta(f)` («FV-120» o «Borrador»), `numeroDocumento(d)` (prefijo y número: «NC261») | `src/formato/facturacion.ts` |
| Imprimir o guardar como PDF un reporte | contenedor `.area-impresion` (solo eso sale en papel, en blanco y negro), `.solo-impresion` (encabezado impreso), `.no-imprimir`; `window.print()` | `src/hud/estilos/base.css` (colores `--impresion-*` en `tokens.css`) | `src/hud/estilos/base.css` |
| Transición entre vistas | `<Transition name="vista">` | `src/hud/estilos/base.css` |
| Datos de prueba / demo | `fetchDemo` (ficha, puntos de atención, suscripción y auditoría en `src/mocks/ficha.ts`; protección de datos, personas, organizaciones y cuentas en `src/mocks/proteccion.ts`: personas «Marta», «Pedro», «Lucía», cuenta `carlos`, NIT `900123456-8`; zonas comunes en `src/mocks/zonas-comunes.ts`; archivo en `src/mocks/archivos.ts` (cuatro guardados, uno por clasificación); portal del residente en `src/mocks/mi.ts` (usuario `residente`: propietario y residente con autoservicio); asambleas en `src/mocks/asambleas.ts` (una reunión en cada estado: «Asamblea ordinaria 2026» con el registro abierto y sin quórum, «… de mitad de año» instalada con quórum y preguntas en cada estado —estados financieros abierta, vigilancia y elección del consejo en borrador, cuota extraordinaria reservada y cerrada—, «… parqueaderos» cerrada con el acta por generar, «… 2025» con el acta publicada; padrón de 40 bienes al 2,5 %; votos con `Idempotency-Key`, `ya_voto` y `no_inscrito`; el WebSocket se reemplaza por consultas periódicas); gestión administrativa en `src/mocks/gestion.ts` (PQRS en varios estados, uno vencido y uno de convivencia; chat dentro y fuera de las 24 h; comunicados en cada estado; la orden «Revisión de la motobomba» la ejecutó el administrador: la verifica `revisor`); portería en `src/mocks/porteria.ts` (usuario `porteria`: control de acceso completo, sin `bienes_privados.ver` ni `personas.ver`; búsquedas `…/acceso/bienes` y `…/acceso/personas`; visitas en cada estado, «Técnico de internet» espera llamada, QR `DAD1.<id de Jardinero>.firma`, PIN demo `482915`; al residente le filtra visitas y paquetes de su bien); tributario en `src/mocks/tributario.ts` (atiende los terceros: crear reutiliza el documento; perfil por entidad: la PH con la versión 1 confirmada y la 2 en borrador, la empresa sin perfil para el aviso; resoluciones FE activa y FV vencida; catálogo con formatos 1001 y 1007; ICA da 422 sin perfil confirmado); facturación en `src/mocks/facturacion.ts` (usuario `facturador`: «Comercial Andina» solo con factura electrónica y sin habilitar —recorre el asistente—, facturas y documentos en cada estado, una nota débito, un documento soporte y recibidas pendiente, con acuse y registrada; «DAD Servicios» con contabilidad y factura electrónica en producción; la PH sin factura electrónica comparte sus facturas con la tesorería; proveedor `simulado`); cartera de la PH en `src/mocks/cartera.ts` (cuota de $ 350.000 + 1 % de fondo para los 40 bienes; los tres meses anteriores liquidados y el actual no; deben T1-101, T1-102, T1-201, T2-301 y T2-302, T1-103 tiene anticipo; acuerdos con `propuesto_por`/`aprobado_por`: T1-102 vigente, T1-201 propuesto por otra cuenta y T2-301 por la de la sesión —no ofrece «Aprobar»; forzarlo da 409—; presupuesto vigente con cuentas del PUC demo); tesorería en `src/mocks/tesoreria.ts` (dos bancos y una caja; recibos aplicado y por identificar; egresos en cada estado, uno registrado por la cuenta de la sesión —no lo puede autorizar— y otro por otra cuenta; facturas de proveedor con retenciones, UVT 52.374, cartera por edades, libros del banco y mapeo guardado de la cuenta corriente para conciliar); contabilidad en `src/mocks/contabilidad.ts` (configuración grupo 2, reglas, rubros, notas y dos plantillas; reportes y CSV con `X-Contenido-Sha256` calculados con los contabilizados; PUC reducido con cuentas propias, centros `ADM`/`MTO`, tipos manuales `CC` y `NC`; meses pasados cerrados, el anterior en revisión, el actual abierto y una reapertura pendiente de otra cuenta; un `CC` contabilizado y dos borradores, uno que no cuadra; terceros; `regla_contable` si no cuadra o la cuenta no admite movimiento); directorio en `src/mocks/directorio.ts` (siete comercios en la PH —«Modistería Rosa» y «Técnico Lavadoras Ya» destacados— y tres nacionales en las empresas; reseñar «Plomería Express» da 409 (moderada); «Busco costurera» sugiere con WhatsApp y «plomero» sin él; enlace público `demo-directorio-7Q4K` estable; tres piezas solo con la publicidad autorizada en `mi.ts`, cupón `ROSA10`); bienes, personas, coeficientes y censo en `src/mocks/unidades.ts` —fuente única de bienes y personas—: 2 torres × 20 bienes, `T1-101` propio, `T2-302` restringido) nómina en `src/mocks/nomina.ts` (en la PH y en «DAD Servicios»: cinco empleados —Andrés Administrador es la cuenta de la sesión y sus desprendibles salen en «Mi nómina» (no para `revisor`), Marta Gómez a término fijo que vence en 30 días, Julián Rojas aprendiz, Lucía Vigilante que vence en 20 días y Pedro Contreras retirado—; periodos: hace dos meses pagado, el mes pasado liquidado por otra cuenta —la sesión lo aprueba— y el actual abierto; liquidar el actual y aprobarlo da 409 `conflicto`; dominicales fuera de domingo y novedades en periodos aprobados dan 422; también atiende el catálogo laboral de la consola); consola de la plataforma en `src/mocks/plataforma.ts` (clientes en cada estado —«Ferretería El Tornillo» suspendida—, cuentas `pedro` con contraseña pendiente y `julian` bloqueada (rol «Soporte» vigente y «Comercial» en el historial; la cuenta de la sesión es el único superusuario: quitarlo da 409), soporte de 2 h que deja `modo_soporte` en la PH, comercios y campañas de «Modistería Rosa», moderación con la pieza «Uniformes…» cargada por la cuenta de la sesión —da 409— y «Vestidos…» por otra, cortes en cada estado); páginas públicas (`src/mocks/publico.ts` y los demos de cada área; funcionan sin iniciar sesión): papeletas `#t=demo-papeleta-<id del asistente>` (4409 presente sin votar, 4401 ya votó, 4303 ausente en la asamblea mixta), registro de remotos en la asamblea mixta (código de cada inmueble = `codigoDemo(índice)`, con dos registros pendientes de la mesa y bloqueo a los tres fallos; el cierre del registro y el ingreso tardío con `autorizar_tardio` también están simulados; los videos de la proyección no guardan los bytes —la pantalla salta los que no cargan—), directorio `#t=demo-directorio-7Q4K`, pantalla `#t=demo-pantalla-ROBLES`, comercio `#t=demo-cupones-ROSA` (cupón `ROSA10`, `VENCIDO1` vencido), certificados `PYS-…`/`DEU-…` válidos y 429 tras 5 fallidos; (usuarios `plataforma` (consola con segundo factor), `operador` (consola sin segundo factor), `fundador` (superusuario antes de crear la entidad de la plataforma), `uno`, `empresa`, `facturador`, `2fa`, `residente` (portal), `porteria`, `revisor` (otra cuenta, para los cuatro ojos), `nuevo` sin roles, `sinverificar`; códigos `123456`; correos `@otra.dad` simulan una cuenta existente); un `Manejador` por área (`json`, `error`, `sinContenido`) | `src/mocks/demo.ts`, `src/mocks/http.ts`, `src/mocks/<area>.ts` |
| Preparar pruebas | `prepararConDemo()` (demo sin latencia simulada: `sinLatenciaDemo()`), `conCapacidades()` (`modo_soporte` opcional), `conConfig()`, `conRespuesta(metodo, ruta, fn)`, `ENTIDAD_PH` | `src/__tests__/ayudantes.ts` |
| Pasos E2E | `entrar()`, `esperarMaqueta()`, `elegirZona()`, `elegirTercero(page, etiqueta, texto, nombre)` | `e2e/utilidades.ts` |

## 4. Tecnologías

| Pieza | Tecnología (versión exacta en `package.json`) | Notas |
|---|---|---|
| Lenguaje | TypeScript 5.9 estricto (+ `noUncheckedIndexedAccess`) | TS 7 aún no es compatible con openapi-typescript |
| Framework | Vue 3.5, `<script setup lang="ts">`, Composition API | Sin Options API |
| Build | Vite 8 | `vue-tsc --build` antes de compilar |
| Enrutamiento | Vue Router 5, modo *history* | Rutas de módulos en diferido |
| Estado | Pinia 4 (stores de configuración: `defineStore('x', () => …)`) | |
| API | `openapi-fetch` + tipos de `openapi-typescript` | `src/api/esquema.d.ts` es **generado** |
| 3D | three.js 0.186 directo (sin TresJS) | Solo en `src/escena/` |
| Iconos | `unplugin-icons` + `@iconify-json/tabler` | Solo se empaqueta lo importado |
| Fuentes | `@fontsource-variable/inter`, `@fontsource/rajdhani` (latin) | Alojadas en el propio build |
| Decimales | `decimal.js-light` | Montos y coeficientes (texto decimal del backend) |
| Código QR | `qrcode-generator` (MIT, sin dependencias) | Solo en «Mi cuenta» (segundo factor), chunk diferido |
| Pruebas unitarias y de componentes | Vitest 5 + `@vue/test-utils` + jsdom, cobertura v8 | |
| Pruebas E2E | Playwright 1.56 (imagen Docker de la misma versión) | Chromium con SwiftShader para WebGL |
| Accesibilidad | `@axe-core/playwright` (WCAG 2.1 AA) | `playwright-core` fijado por `overrides` |
| Calidad | ESLint (vue + typescript-eslint), Prettier | |
| Contenedores | Docker: `node:24-alpine` (dev/build), `nginx:alpine` (preview), Playwright (e2e) | |
| UI de formularios | Componentes `Hud*` sobre controles nativos (`<select>`, `<input type=date>`, `<dialog>`) | PrimeVue **no** se incorpora: desde la v5 su licencia es comercial (ver reglas) |

Reglas de dependencias:
- **Solo software libre y gratuito** (MIT, Apache 2.0, BSD, ISC). Revisar la licencia de la
  versión exacta (`LICENSE` del paquete), no solo el campo `license`: si una versión nueva cambia
  a una licencia comercial o con clave, no se actualiza y se busca alternativa.
- Versiones **exactas** (`--save-exact`) con **al menos 2 semanas** de publicadas
  (`npm install --before=<fecha>`). Nunca rangos `^`/`~`.
- Antes de agregar una librería: ¿lo resuelve la plataforma, Vue o algo ya instalado? ¿Cuántos KB
  suma al bundle inicial? Se prefiere lo que permite importar solo lo usado.
- Si la imagen de Playwright cambia de versión, `@playwright/test` y el `overrides` cambian igual.

## 5. Convenciones de código

### Generales
- **Responder siempre en español** a quien trabaja en el repositorio: mensajes, avisos entre
  pasos, preguntas, resúmenes y cierres de tarea, sin excepción (también en sesiones largas).
- **Español** en nombres de archivos, variables, funciones, tipos, comentarios y textos (igual que
  el backend y su contrato). Términos técnicos sin traducción forzada (`store`, `props`, `slot`).
- Textos para el usuario: claros, en **usted**, sin jerga técnica; los errores dicen qué hacer.
- Archivos: componentes y vistas en `PascalCase.vue` (vistas con sufijo `View`), composables
  `useAlgo` en `camelCase.ts`, resto en `kebab-case.ts` o `camelCase.ts` según la carpeta.
- Alias `@/` → `src/`. Imports ordenados: librerías, `@/…`, relativos.
- Sin `any`, sin `// @ts-ignore`, sin `!` salvo que el invariante sea evidente y cercano.
  Prohibido desactivar reglas de lint para "hacer pasar".
- Exportaciones nombradas (salvo componentes `.vue`). Sin barriles `index.ts` que oculten
  dependencias.
- Fechas: el backend envía UTC; se muestran en la `zona_horaria` de la copropiedad, nunca la del
  navegador. Montos y coeficientes: texto decimal → `decimal.js-light`; **nunca `Number()` para
  calcular**.

### Componentes Vue
- `<script setup lang="ts">` siempre. Orden del bloque: imports → props/emits/model → stores y
  composables → estado → computados → funciones → ciclo de vida.
- Props tipadas con `defineProps<{…}>()` y `withDefaults`; eventos con
  `defineEmits<{ nombre: [args] }>()`; doble enlace con `defineModel`. **Nunca mutar props.**
- `computed` para derivar; `watch` solo para efectos (llamar a la API, sincronizar algo externo).
- Plantillas sin lógica: lo que no sea trivial va a un `computed` o una función.
- Todo listener o temporizador que se crea en `onMounted` se libera en `onBeforeUnmount`.
- Prohibido `v-html` con datos que no sean constantes del código.
- Cada pantalla que carga datos maneja **cargando, vacío y error** (con `mensajeDeError`).
- Estilos `scoped`; para estilizar hijos, `:deep()` acotado.

### Estado y datos
- Estado compartido entre pantallas → Pinia. Estado local → `ref` en el componente. Estado de un
  módulo → store dentro de `src/modulos/<seccion>/`.
- Llamadas al backend solo con `exigir(api()…)`; decidir por `error.codigo`, nunca por el texto.
- Tras un 403 `sin_permiso` o `modulo_no_habilitado`: `useEntidad().refrescar()`.
- POST que crean algo: una `idempotencia()` **por acción del usuario**, reutilizada al reintentar.
- Listados: paginación por cursor (`limite`, `despues`, `siguiente`), sin números de página.
- Permisos y módulos solo con `tieneModulo` / `tienePermiso` y el mapa de secciones; nunca deducir
  permisos de los nombres de los roles. El frontend **oculta**; el backend **decide**.

## 6. Navegación y módulos

- `src/escena/mapa-modulos.ts` es el **único** lugar que relaciona secciones, acciones, módulos
  contratables y permisos. La maqueta, el menú alterno y el menú lateral salen de ahí.
- Una zona sin módulo contratado se muestra **apagada** (no se oculta); sin permisos, "sin acceso".
- Ruta de un módulo: `/e/:entidadId/:seccion/:accion?/:id?` (`:id` = detalle de un recurso). Se conservan `?zona=` (bien común
  preseleccionado) y `?origen=` (zona a la que vuelve "Volver a la maqueta").
- La vista de cada acción se registra en `src/app/vistas-modulos.ts` (`seccion/accion` → import
  diferido); `ModuloView` la monta dentro del marco. `pantallas/` nunca importa `modulos/`.
- Pasos para un módulo nuevo: skill `.claude/skills/nuevo-modulo`, `docs/plan-frontend.md` y el
  plan del módulo en `docs/planes/`.

## 7. Maqueta 3D y rendimiento

Presupuesto (verificado por `scripts/presupuesto.mjs` en cada `npm run build`; el build falla si
se excede):

| Medida | Límite |
|---|---|
| JS inicial (login) | ≤ 120 KB gzip, sin three.js |
| Chunk del motor 3D (`EscenaCanvas`) | ≤ 220 KB gzip |
| JS propio de cada módulo (`src/modulos/<seccion>/`) | ≤ 90 KB gzip |

Reglas del motor:
- Render **bajo demanda**: no agregar bucles continuos; pedir cuadros con `solicitar()` solo
  mientras algo cambia. El holograma del login es la única animación continua (≤ 30 fps).
  Fuera del motor, las ilustraciones SVG (404, carga) animan solo `transform`/`opacity` en CSS y
  se detienen con `prefers-reduced-motion`.
- Reutilizar geometrías y materiales del `Kit`; **no crear materiales por malla**. Para un estado
  visual nuevo se agrega un rol o una paleta, no materiales sueltos.
- Sin sombras en tiempo real, sin postprocesado, sin texturas pesadas (las del kit se generan en
  un canvas pequeño). Modelos `.glb` solo en la fase opcional y con presupuesto propio.
- Selección por cajas (`Box3`) por zona, no por malla.
- Todo lo que se crea se libera en `destruir()` / `Kit.liberar()`.
- Respetar los niveles de `calidad.ts` (`baja` sin detalle) y `prefers-reduced-motion`.
- Tras cambiar la escena: `make e2e` y revisar en escritorio (1440×900) y en móvil (Pixel 7).

## 8. Estilos, sistema HUD y responsive

- Colores, tipografías, radios y tiempos **solo desde los tokens** (`src/hud/estilos/tokens.css`).
  Nada de colores sueltos en componentes. La identidad DAD se aplicará cambiando los tokens.
- Antes de crear un estilo, usar o extender un componente `Hud*` o una clase base.
- **Mobile first** y fluido: funciona desde **360 px** hasta pantallas grandes; `clamp()`, grid
  con `auto-fill/minmax`, `dvh` para alto completo. Sin desbordes horizontales.
- Objetivos táctiles de al menos 40×40 px; `font-size` ≥ 16 px en campos (evita el zoom de iOS).
- Puntos de corte de referencia: 720 px (barra compacta), 760 px (panel → hoja inferior),
  900 px (menú lateral → cajón).
- Animaciones solo con `transform`/`opacity` y con las variables de tiempo (que valen 0 con
  movimiento reducido).

## 9. Accesibilidad (WCAG 2.1 AA)

- HTML semántico (`button` para acciones, `a`/`RouterLink` para navegar, encabezados en orden,
  listas con `ul/li`, landmarks `main`/`nav`/`aside`).
- Todo control con nombre accesible que **contenga su texto visible**; iconos decorativos con
  `aria-hidden="true"`; botones solo de icono con texto `.solo-lector`.
- Contraste ≥ 4.5:1 en texto (los tokens de texto ya lo cumplen; no aclarar fondos sin verificar).
- Foco visible siempre; `Escape` cierra paneles; lo que está oculto fuera de pantalla no recibe
  foco (`visibility: hidden`).
- El lienzo 3D es `aria-hidden`: su equivalente accesible son las etiquetas HTML y el menú alterno.
- `e2e/accesibilidad.spec.ts` (axe) debe pasar sin violaciones graves; una pantalla nueva se
  agrega a esa prueba.

## 10. Pruebas

Toda funcionalidad nueva o modificada lleva pruebas, incluidos los casos de error.

| Nivel | Herramienta | Qué cubre | Dónde |
|---|---|---|---|
| Unitarias | Vitest | Funciones puras, stores, composables, cliente HTTP, mapa de módulos | `src/__tests__/*.test.ts` |
| Componentes | Vitest + Vue Test Utils | Renderizado según props y permisos, eventos, accesibilidad básica | `src/__tests__/<Componente>.test.ts` |
| E2E | Playwright | Flujos completos contra el build de producción (modo demo), escritorio y móvil | `e2e/*.spec.ts` |
| Accesibilidad | axe-core en Playwright | WCAG 2.1 AA en cada pantalla | `e2e/accesibilidad.spec.ts` |
| Peso | `scripts/presupuesto.mjs` | Presupuesto del §7 | En cada build |

Qué exige cada cambio:
- **Lógica nueva** (función, store, composable, regla de permisos): pruebas unitarias con éxito,
  error y bordes.
- **Componente nuevo o extendido**: prueba de componente (qué muestra según props/permisos, qué
  emite).
- **Pantalla o flujo nuevo**: escenario E2E y revisión de accesibilidad.
- **Bug corregido**: primero una prueba que lo reproduce, luego la corrección.

Cobertura mínima (falla `make verificar` si baja), sobre `src/api`, `src/stores`,
`mapa-modulos.ts` y `navegacion.ts`: líneas y sentencias 80 %, funciones 80 %, ramas 70 %. Al
crear un módulo, su lógica se agrega al `include` de cobertura en `vite.config.ts`.

Buenas prácticas:
- Nombres de prueba en español que describen el comportamiento («sin el módulo contratado no
  ofrece acciones»).
- Probar comportamiento visible, no detalles internos. En E2E, localizar por **rol y nombre
  accesible** (`getByRole`, `getByLabel`), nunca por clases CSS.
- Datos de prueba con el backend simulado (`fetchDemo` / `prepararConDemo`) o un transporte
  falso; nunca contra servidores reales. Cada prueba deja el estado limpio (`localStorage`,
  Pinia nueva).
- Sin esperas fijas (`waitForTimeout`) en E2E: esperar condiciones (`expect(...).toBeVisible()`).
- Una prueba inestable se arregla o se elimina; nunca se reintenta hasta que pase. Para detectar
  inestabilidad: `make e2e ARGS="--repeat-each=3"`. Proyectos: `escritorio` (1440×900), `movil`
  (Pixel 7) y `tableta` (768×1024 táctil, solo `e2e/porteria.spec.ts`). Playwright corre con 2 workers: la maqueta
  se dibuja por software y más navegadores en paralelo saturan la CPU.

## 11. Seguridad

- Token de acceso solo en memoria; el de renovación en `localStorage`. La renovación pasa por
  `renovar()` (una sola a la vez entre pestañas); no se llama al endpoint de renovación desde otro
  lugar.
- El cierre de sesión limpia primero en el navegador y luego revoca en el servidor.
- Nada secreto en `config.json` ni en el código: es público. Sin credenciales en commits.
- Prohibido `v-html` con datos externos; no construir URLs con datos sin validar (ej.: `volver`
  solo acepta rutas internas).
- No registrar en consola datos personales ni tokens.
- Enlaces de descarga firmados: pedirlos justo antes de abrirlos; no guardarlos.

## 12. Documentación

- TSDoc (`/** … */`) en todo lo exportado que no sea obvio: qué hace y por qué, no cómo.
- Comentarios solo para explicar decisiones no evidentes; sin código comentado.
- `docs/guia-pruebas-y-despliegue.md` (cómo correr la web en local y en el VPS) si cambian comandos,
  puertos, `config.json`, Docker, Nginx, el empaquetado, los usuarios del demo o lo que la web
  exige al servidor o al backend; la skill `.claude/skills/actualizar-guia` indica cómo;
- `README.md` si cambian comandos, despliegue o estructura; `docs/plan-frontend.md` y
  `docs/planes/` si cambia una decisión o se completa una fase; el inventario del §3 si se crea
  una pieza reutilizable.
- `docs/` es **local y no se versiona** (está en `.gitignore`): guías del backend, planes y
  solicitudes al backend. Única excepción versionada: `docs/guia-pruebas-y-despliegue.md`. Lo demás
  que deba quedar en el repositorio va en `README.md` o `AGENTS.md`.

## 13. Definición de terminado

- [ ] Se revisó qué reutilizar (§3) y se respetan las capas (§2); el resumen dice qué se
      reutilizó o extendió.
- [ ] `make verificar` pasa (tipos, lint y pruebas con cobertura).
- [ ] Hay pruebas para lo nuevo o modificado (§10), incluidos casos de error.
- [ ] Si cambió una pantalla o un flujo: `make e2e` pasa (flujos y accesibilidad) en escritorio
      y en móvil.
- [ ] `make build` pasa (incluye el presupuesto de peso).
- [ ] Funciona desde 360 px, con teclado y sin WebGL (menú alterno).
- [ ] Documentación e inventario actualizados (§12); `AGENTS.md` si cambió tecnología o convención.
- [ ] Si el cambio toca comandos, Docker, Nginx, `config.json`, puertos, el demo o el despliegue:
      `docs/guia-pruebas-y-despliegue.md` actualizada en el mismo commit (skill `actualizar-guia`).

## 14. Comandos

| Acción | Comando |
|---|---|
| Ver todos | `make` |
| Primera vez | `make instalar` |
| Desarrollo (`:5173`) | `make dev` |
| Shell en el contenedor | `make sh` |
| Tipos del contrato | `make tipos-api` (lee `$(BACK_DIR)/apps/api/openapi.json`, omite los `operationId` repetidos del contrato y guarda su huella en `src/api/contrato.huella`; `make verificar` avisa si el backend cambió) |
| Verificación completa | `make verificar` |
| Pruebas unitarias / con cobertura | `make test` · `make cov` (informe en `coverage/`) |
| E2E + accesibilidad | `make e2e` · `make e2e ARGS="e2e/flujos.spec.ts --project movil"` |
| Build / paquete | `make build` · `make paquete VERSION=x.y.z` |
| Build final con Nginx (`:8088`) | `make preview` |
| Dependencia nueva | `make sh` → `npm install <pkg> --save-exact --before=<fecha>` |

## 15. Git

- Rama principal `main`; trabajo en `feature/<tema>`, `fix/<tema>`, `docs/<tema>`.
- Commits en español, en imperativo y con un solo propósito (`Agregar módulo de reservas`).
- Identidad del proyecto: `barale2906 <alexanderbarajas@gmail.com>` (configurada en el repo).
- No subir `node_modules/`, `dist/`, paquetes `.tar.gz`, `coverage/` ni informes de pruebas.

## 16. No hacer

- No instalar nada en el equipo: todo corre en Docker.
- No escribir código nuevo sin buscar antes qué reutilizar (§3).
- No duplicar código: extender o extraer.
- No importar `three` fuera de `src/escena/` ni cargar la escena de forma síncrona.
- No editar `src/api/esquema.d.ts` ni `src/api/contrato.huella` a mano.
- No usar `any`, `v-html` con datos externos ni `Number()` para montos.
- No usar colores o tamaños sueltos fuera de los tokens.
- No desactivar lints ni pruebas, ni bajar umbrales de cobertura o del presupuesto para que pase.
- No incorporar tecnología sin actualizar este documento.
