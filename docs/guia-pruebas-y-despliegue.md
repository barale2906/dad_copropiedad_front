# Guía paso a paso: probar en local y desplegar en un VPS

Para quien va a **abrir la web de DAD Copropiedad, entrar y probarla**. Tiene dos partes:

- **Parte A**: levantarla en su equipo (con datos simulados o contra el backend real).
- **Parte B**: publicarla en un VPS Ubuntu con HestiaCP para que la use más gente.

Esta guía es el recorrido corto. Las pautas de desarrollo están en [`AGENTS.md`](../AGENTS.md) y la
guía equivalente del backend (que levanta la API, la base de datos y el correo) está en
`dad_copropiedad_back/docs/guia-pruebas-y-despliegue.md`.

> **Mantenimiento de esta guía.** Si un cambio toca comandos, puertos, `config.json`, el
> Dockerfile, el compose, el Nginx, el empaquetado, los usuarios del modo demo o cualquier paso de
> arranque o despliegue, esta guía se actualiza **en el mismo commit**. La skill
> `.claude/skills/actualizar-guia/` explica cómo y trae la tabla de «qué cambio toca qué sección»
> (al final de este archivo).

---

## Qué se levanta y en qué puerto

| Pieza | Puerto | Para qué |
|---|---|---|
| Servidor de desarrollo (`make dev`) | `5173` | Vite con recarga en caliente. El código se monta como volumen |
| Build final con Nginx (`make preview`) | `8088` | El mismo `dist/` y la misma configuración de Nginx que va al VPS |
| API del backend (otro repositorio) | `8080` | Solo si prueba contra el backend real (A4) |
| Mailpit del backend | `8025` | Bandeja de correos de prueba (códigos para definir contraseña) |

La web **no tiene servidor propio en producción**: son archivos estáticos (`dist/`) que sirve
Nginx. Todo lo que cambia entre ambientes está en `config.json`.

---

# Parte A. Probar en local

## A1. Requisitos (una sola vez)

- **Docker** con Compose y BuildKit, y **Make**. No se instala Node ni nada más en el equipo.
- Los puertos `5173` y `8088` libres (el de desarrollo se cambia con `DEV_PUERTO`, ver A8).
- Linux/macOS con el usuario en el grupo `docker` (`docker ps` debe funcionar sin `sudo`).

## A2. Primera vez

```bash
cd dad_copropiedad_front
make instalar     # construye la imagen de desarrollo y hace npm ci en un volumen de Docker
```

> `BACK_DIR` (por defecto `../../back/dad_copropiedad_back`) se monta como solo lectura para
> `make tipos-api`. Si el backend está en otra ruta, defina `BACK_DIR=/ruta/al/backend`
> (`export BACK_DIR=…` o delante del comando). Si la ruta no existe, Docker la crea vacía y
> propiedad de `root`; bórrela y corrija la variable.

## A3. Probar con datos simulados (modo demo, sin backend)

```bash
make dev          # http://localhost:5173
```

Si el 5173 está ocupado: `DEV_PUERTO=5174 make dev` (el registro de Vite seguirá diciendo 5173: es el
puerto interno del contenedor; use el que usted eligió).

`public/config.json` trae `"modoDemo": true`: la app responde con datos simulados con el formato
del contrato (`src/mocks/`). **Cualquier contraseña entra**; el usuario decide qué se ve:

| Usuario contiene | Resultado |
|---|---|
| (cualquiera) | 4 entidades → selector |
| `uno` | 1 PH → entra directo a la maqueta del conjunto |
| `empresa` | 1 empresa con contabilidad y factura electrónica → maqueta de oficina |
| `facturador` | 1 empresa solo con factura electrónica (sin contabilidad y sin habilitar ante la DIAN) |
| `2fa` | pide segundo factor (código `123456`) |
| `residente` | portal del residente (propietario y residente con autoservicio) |
| `porteria` | control de acceso completo (portería) |
| `revisor` | otra cuenta, para probar los «cuatro ojos» (aprobar lo que registró otra persona) |
| `plataforma` | consola de la plataforma con segundo factor |
| `operador` | consola de la plataforma con una cuenta **sin** segundo factor |
| `fundador` | superusuario sin ninguna entidad: primer arranque de la plataforma |
| `nuevo` / `sinverificar` | cuenta sin roles / sin verificar |

Los códigos de verificación del demo son `123456`. Los correos `@otra.dad` simulan una cuenta que
ya existe. Los datos del demo se reinician en cada inicio de sesión. La lista completa y los datos
de cada área están en [`AGENTS.md`](../AGENTS.md) §3 (fila «Datos de prueba / demo»).

**Páginas públicas** (sin iniciar sesión; el token va en el fragmento `#t=`). El identificador de
la copropiedad de la primera PH del demo es `01930000-0000-7000-8000-000000000001`:

| Página | Dirección de prueba (en `http://localhost:5173`) |
|---|---|
| Directorio | `/directorio/01930000-0000-7000-8000-000000000001#t=demo-directorio-7Q4K` |
| Pantalla del lobby | `/pantalla/01930000-0000-7000-8000-000000000001#t=demo-pantalla-ROBLES` |
| Comercio (cupones) | `/comercio#t=demo-cupones-ROSA` (cupón `ROSA10`; `VENCIDO1` vencido) |
| Papeleta de asamblea | `/papeleta/01930000-0000-7000-8000-000000000001#t=demo-papeleta-<id del asistente>` (asistentes 4409 presente sin votar, 4401 ya votó, 4303 ausente; sus ids están en `src/mocks/asambleas.ts`) |
| Recibo de la convocatoria (enlace del correo) | `/recibido/01930000-0000-7000-8000-000000000001#t=demo-recibo-01930000-0000-7000-8000-000000004002` (la asamblea extraordinaria convocada; abrir no confirma, el botón sí) |
| Registro de asistentes remotos (sin sesión) | `/registro-asamblea/01930000-0000-7000-8000-000000000001/01930000-0000-7000-8000-000000004003` (asamblea mixta con el registro abierto; el código de cada inmueble es `1000 + (índice × 137) mod 9000`, por ejemplo `1137` para el segundo; tres códigos malos seguidos bloquean el inmueble; la mesa valida en «Mesa de registro» → «Registros por validar», y en «Convocar» de una asamblea virtual o mixta están la hoja de códigos y el enlace; «Cerrar el registro» en la mesa exige `asambleas.conducir`: cerrado, registrar a alguien nuevo da 409 hasta marcar «Autorizar el ingreso tardío», que lo deja como «Tardío» con quien aprobó; los videos de la proyección se preparan en «Convocar» → Anexos y en la asamblea ya convocada: hasta 5, MP4/WebM de 24 MB o una dirección `https://…`, y la pantalla de «Proyección en sala» los repite en bucle, sin sonido hasta pulsar «Activar el sonido», mientras el registro está abierto) |
| Verificar un certificado | `/verificar/01930000-0000-7000-8000-000000000001` (códigos `PYS-…`/`DEU-…`; 429 tras 5 fallidos) |

**Sin WebGL**: si el navegador no soporta WebGL, la maqueta 3D se reemplaza por el menú alterno.
Todo se puede usar desde ahí.

## A4. Probar contra el backend real

1. **Levante el backend** (otro repositorio) siguiendo su guía, partes A2 a A5:
   `make setup`, `make api`, `make gateway` y `make superusuario`. Necesita la API en
   `http://localhost:8080` y el **gateway** corriendo (envía los correos con los códigos).
2. **Cambie `public/config.json`** (sin reiniciar nada; basta recargar la página):
   ```json
   { "apiUrl": "http://localhost:8080", "modoDemo": false, "contactoComercial": "" }
   ```
   `apiUrl` es el origen del backend **sin** `/api/v1`.
3. **CORS**: el `.env` del backend ya trae `CORS_ORIGENES=http://localhost:5173`. Si abre la web
   en otro origen (por ejemplo `http://localhost:8088` con `make preview`), agréguelo ahí, sin `/`
   final y separado por comas, y reinicie la API.
4. Entre con el superusuario del backend (usuario **o** correo, y su contraseña).
5. **Primer arranque** (solo con la base vacía). La web muestra «Configure la plataforma»:
   cree ahí la empresa que opera la plataforma. El segundo factor solo se pide si el backend
   tiene `PLATAFORMA_EXIGE_SEGUNDO_FACTOR=true` (en producción, siempre).
6. En esa empresa, **Centro de operación → Clientes → Dar de alta** crea las copropiedades y las
   demás empresas con sus administradores.

> **No suba este cambio.** `public/config.json` está versionado y debe quedar con
> `"modoDemo": true`. Al terminar, `git checkout public/config.json`.

## A5. Probar el build final (igual que en el VPS)

```bash
make preview      # http://localhost:8088 — Nginx con docker/nginx.conf y el build de producción
```

Sirve el `dist/` con la misma configuración de Nginx que va al VPS: vuelta a `index.html`, caché
larga en `/assets/` y `no-store` en `config.json`. Sirve para comprobar rutas directas (recargar
`/e/…` no debe dar 404) y el peso. Usa el `config.json` que tenía `public/` al construir.
Detener: `Ctrl+C`.

`make build` genera `./dist` y **falla si se excede el presupuesto de peso** (JS inicial,
motor 3D y cada módulo; ver `AGENTS.md` §7).

## A6. Correr las pruebas

```bash
make verificar                          # contrato + tipos + lint + unitarias con cobertura
make test                               # solo unitarias y de componentes
make e2e                                # E2E + accesibilidad, escritorio y móvil (tarda varios minutos)
make e2e ARGS="e2e/flujos.spec.ts --project movil"     # un archivo o un proyecto
make e2e ARGS="--repeat-each=3"         # detectar pruebas inestables
```

`make e2e` construye el build de producción, lo sirve en `:8088` y lo detiene al terminar. Los
informes quedan en `coverage/`, `playwright-report/` y `test-results/` (fuera de Git);
`make limpiar` los borra.

## A7. Probar desde el celular (misma red)

1. `make dev` ya escucha en todas las interfaces. Busque la IP de su equipo (`hostname -I`) y abra
   `http://<IP>:5173` desde el celular.
2. Con el backend real, `apiUrl` debe ser `http://<IP>:8080` (no `localhost`, que en el celular es
   el propio celular) y `http://<IP>:5173` debe estar en `CORS_ORIGENES` del backend.
3. La cámara (firma, foto, lector QR) solo funciona en **HTTPS** o en `localhost`; por IP la app
   usa el respaldo del selector de archivos. Para probar la cámara de verdad, use el VPS (Parte B)
   o un túnel con HTTPS.

## A8. Problemas frecuentes

| Síntoma | Causa y solución |
|---|---|
| `port is already allocated` / `address already in use` | Otro servicio (a menudo otro proyecto en Docker) usa `5173` u `8088`. Para el desarrollo: `DEV_PUERTO=5174 make dev` y abra `http://localhost:5174` (con el backend real, agregue ese origen a `CORS_ORIGENES`). Para `make preview`, libere el `8088`. Vea quién usa el puerto con `docker ps` o `ss -ltnp`. |
| `make dev` no recarga al editar | Sobre `/mnt` los eventos de archivos pueden no llegar; el compose ya activa el sondeo (`CHOKIDAR_USEPOLLING`). Reinicie `make dev`. |
| `permission denied` en `node_modules` | Volumen creado como `root`: `docker compose down -v` y `make instalar`. |
| Muestra datos que no son suyos | `modoDemo` sigue en `true` en `public/config.json` (A4). |
| «No se pudo conectar» / error de red con el backend | La API no está arriba (`curl localhost:8080/health`) o `apiUrl` está mal escrito. |
| Error de CORS en la consola del navegador | El origen exacto de la web no está en `CORS_ORIGENES` del backend (A4, paso 3). |
| No llega el código para definir contraseña | El gateway del backend no está corriendo (envía los correos); revise Mailpit en `:8025`. |
| `429` al iniciar sesión varias veces | Límite de intentos del backend; espere un minuto. |
| `make e2e` falla por falta de memoria o es lento | La maqueta se dibuja por software; corre con 2 workers. Cierre otras aplicaciones pesadas. |
| `make verificar` avisa que el contrato cambió | El backend cambió su `openapi.json`: `make tipos-api` y revise los tipos. |
| `make build` falla por el presupuesto | Un chunk superó su límite (`AGENTS.md` §7): no se sube el límite, se reduce el peso. |

Para detener todo: `Ctrl+C` en `make dev` y, si quedó algo, `docker compose down`.

---

# Parte B. Publicar en un VPS Ubuntu (HestiaCP)

El VPS **no compila nada ni necesita Node**: recibe un paquete de archivos estáticos y Nginx los
sirve con TLS. La API y el gateway son el backend (su guía, parte B).

## B1. Qué necesita antes de empezar

- El **backend desplegado** y respondiendo en `https://api.<dominio>` (guía del backend, B4–B5).
- Un subdominio para la web, por ejemplo `app.<dominio>`, creado en **HestiaCP → Web** con
  **SSL (Let's Encrypt)** activo. HestiaCP crea su directorio público en
  `/home/<usuario>/web/app.<dominio>/public_html`.
- Acceso SSH al VPS y, en su equipo, este repositorio con Docker.

## B2. Generar el paquete (en su equipo)

```bash
make paquete VERSION=0.1.0
# → dad-front-0.1.0.tar.gz y dad-front-0.1.0.tar.gz.sha256
```

Usa `VERSION` del `package.json` si no se indica. El paquete no contiene secretos ni
configuración de ambiente: su `config.json` es el de demo y **se corrige en el servidor**.

## B3. Subir y verificar

```bash
scp dad-front-0.1.0.tar.gz dad-front-0.1.0.tar.gz.sha256 usuario@vps:/tmp/
# En el VPS:
cd /tmp && sha256sum -c dad-front-0.1.0.tar.gz.sha256      # debe decir: OK
```

## B4. Primer despliegue

En el VPS (reemplace `<hestia>` por el usuario de HestiaCP dueño del dominio):

```bash
WEB=/home/<hestia>/web/app.<dominio>/public_html
sudo -u <hestia> tar -xzf /tmp/dad-front-0.1.0.tar.gz -C "$WEB"
sudo -u <hestia> nano "$WEB/config.json"
```

Deje `config.json` así (la API es la de B1; `modoDemo` **siempre `false`** fuera de pruebas):

```json
{ "apiUrl": "https://api.<dominio>", "modoDemo": false, "contactoComercial": "ventas@<dominio>" }
```

`contactoComercial` es el correo que se ofrece cuando un módulo no está contratado (opcional).
HestiaCP deja un `index.html` de bienvenida y otros archivos de muestra en `public_html`: el
paquete reemplaza el `index.html`; borre el resto (`robots.txt` se puede conservar).

## B5. Plantilla de Nginx (una sola vez)

La web es un SPA con URLs limpias (`/e/<entidad>/…`): sin el *fallback* a `index.html`, recargar
una pantalla da 404. Las directivas de referencia están en [`docker/nginx.conf`](../docker/nginx.conf)
(son las que prueba `make preview`). En HestiaCP se aplican con una **plantilla propia**
([documentación oficial](https://hestiacp.com/docs/server-administration/web-templates)): no edite
las predeterminadas, porque las actualizaciones las sobrescriben.

```bash
# En el VPS. Compruebe primero dónde están las plantillas de su versión:
ls /usr/local/hestia/data/templates/web/nginx/            # y la subcarpeta php-fpm/ si existe
T=/usr/local/hestia/data/templates/web/nginx/php-fpm
sudo cp $T/default.tpl  $T/dad-front.tpl      # HTTP
sudo cp $T/default.stpl $T/dad-front.stpl     # HTTPS (SSL)
sudo chmod 644 $T/dad-front.tpl $T/dad-front.stpl
```

En **ambas** copias, reemplace el bloque `location / { … }` completo por este (el resto del
archivo —`location /error/`, bloqueo de ocultos, `include` de los `nginx.conf_*` del dominio—
se conserva):

```nginx
    # Archivos con hash en el nombre: caché de un año.
    location /assets/ {
        add_header Cache-Control "public, max-age=31536000, immutable";
        try_files $uri =404;
    }

    # Configuración por ambiente y página de entrada: siempre frescas.
    location = /config.json {
        add_header Cache-Control "no-store";
        try_files $uri =404;
    }
    location = /index.html {
        add_header Cache-Control "no-cache";
    }

    # Router en modo history: toda ruta desconocida vuelve a index.html.
    location / {
        try_files $uri $uri/ /index.html;
    }
```

Después, en HestiaCP: **Web → `app.<dominio>` → Editar → Avanzado → Plantilla Nginx →
`dad-front`**, guardar. Si la plantilla no aparece en la lista, reinicie Hestia y Nginx
(`sudo systemctl restart hestia nginx`) y vuelva a guardar el dominio.

## B6. Ajustes en el backend

- `CORS_ORIGENES` del backend (`.env.produccion`) debe contener el origen **exacto** de la web:
  `https://app.<dominio>` (sin `/` final). Luego `dc up -d api`.
- El **tablero en vivo de las asambleas** abre un WebSocket a `wss://api.<dominio>/…/en-vivo`. El
  Nginx de la **API** debe dejarlo pasar (bloque `location ~ …en-vivo$` de la guía del backend,
  `despliegue.md` §6). Sin eso la pantalla sigue funcionando con consultas cada pocos segundos.
- No agregue cabeceras `Access-Control-*` en Nginx: la API responde el CORS por sí misma.

## B7. Verificación después de cada despliegue

1. `https://app.<dominio>` abre el inicio de sesión (con el candado de TLS).
2. `https://app.<dominio>/config.json` muestra su `apiUrl`, con `modoDemo: false`.
3. Entre con un usuario real. Un error de red o de CORS en la consola apunta a B6.
4. **Recargue** una pantalla interna (`/e/…`): debe abrir, no dar 404 (B5).
5. Abra una página pública (papeleta, directorio) en una ventana privada: no debe pedir sesión.
6. Con WebGL desactivado en el navegador, el menú alterno debe permitir usar todo.

## B8. Actualizar a una versión nueva

```bash
# En su equipo
make paquete VERSION=0.1.1
scp dad-front-0.1.1.tar.gz dad-front-0.1.1.tar.gz.sha256 usuario@vps:/tmp/

# En el VPS
cd /tmp && sha256sum -c dad-front-0.1.1.tar.gz.sha256
WEB=/home/<hestia>/web/app.<dominio>/public_html
cp "$WEB/config.json" /tmp/config.json.respaldo
sudo -u <hestia> tar -xzf dad-front-0.1.1.tar.gz -C "$WEB" --exclude=./config.json
```

`--exclude=./config.json` conserva la configuración del servidor (el paquete trae la de demo).
Los archivos de `assets/` llevan hash en el nombre, así que las versiones conviven y quien tiene
la web abierta no se queda sin sus fragmentos; limpie `assets/` de versiones viejas de vez en
cuando (por ejemplo `find "$WEB/assets" -mtime +30 -delete`). Después, repita B7.

## B9. Volver a la versión anterior

Conserve siempre el `.tar.gz` anterior en el VPS (`/opt/dad-front/` o similar). Para volver,
repita B8 con ese paquete. El front y el backend se versionan por separado: si el cambio dependía
de un contrato nuevo del backend, vuelva también la imagen del backend (su guía, B9).

## B10. Problemas frecuentes en el VPS

| Síntoma | Causa y solución |
|---|---|
| 404 al recargar una pantalla | La plantilla Nginx no está aplicada o le falta el `try_files … /index.html` (B5). |
| Pantalla en blanco tras actualizar | Quedó un `index.html` en caché o faltan archivos de `assets/`: `Ctrl+F5`; compruebe que el `tar` extrajo completo. |
| Entra a datos de demostración | `config.json` del servidor con `modoDemo: true`: corríjalo (B4) y recargue. |
| Tras actualizar volvió el demo o cambió la API | Se sobrescribió `config.json`: use `--exclude=./config.json` (B8) y restaure el respaldo. |
| Error de CORS en la consola | El origen exacto no está en `CORS_ORIGENES` del backend (B6). |
| Error de red / 502 al llamar a la API | `apiUrl` mal escrito, o la API caída (`curl https://api.<dominio>/health`). |
| El tablero de asamblea no es «en vivo» | El Nginx de la API no deja pasar el WebSocket (B6). Sigue funcionando por consultas periódicas. |
| La cámara (firma, foto, QR) no abre | Se necesita HTTPS válido: revise el certificado de Let's Encrypt del dominio. |
| La plantilla no aparece en HestiaCP | Permisos (`root`, `644`) o falta reiniciar Hestia y Nginx (B5). |

---

# Anexo. Qué cambio obliga a actualizar esta guía

La skill `actualizar-guia` usa esta tabla. Si cambia algo de la columna izquierda, revise la
sección indicada **en el mismo commit**.

| Si cambia… | Actualice |
|---|---|
| `Makefile` (objetivos, nombres, variables como `BACK_DIR` o `VERSION`) | A2–A6, B2, B8 y el comando mencionado en cualquier tabla de problemas |
| `docker-compose.yml` (puertos, servicios, volúmenes, perfiles) | Tabla de puertos, A2, A3, A5, A8 |
| `docker/Dockerfile` (etapas, versiones de Node o Nginx, `export`) | A5, B2 |
| `docker/nginx.conf` | B5 (el bloque copiado debe ser idéntico) y A5 |
| `public/config.json` o `src/app/config.ts` (claves nuevas, renombradas o retiradas) | A3, A4, B4, B7, B10 |
| Usuarios, datos o rutas públicas del modo demo (`src/mocks/`, `src/app/router.ts`) | Tablas de A3 |
| `package.json` → scripts, o el presupuesto de peso (`scripts/presupuesto.mjs`) | A5, A6 |
| Puertos del servidor de desarrollo o de `vite.config.ts` (`base`, `server`) | Tabla de puertos, A3, A7, B5 |
| Playwright (versión de la imagen, proyectos, workers) | A6, A8 |
| Requisitos del backend (CORS, WebSocket, URL pública, versión del contrato) | A4, B6, B10 |
| Rutas de HestiaCP, forma de empaquetar o de publicar | B1–B9 |
| Un módulo nuevo que exija algo del servidor (WebSocket, cámara, HTTPS, un encabezado) | B6, B7, B10 y A7 |
