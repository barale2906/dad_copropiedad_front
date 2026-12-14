---
name: actualizar-guia
description: Mantiene al día docs/guia-pruebas-y-despliegue.md (cómo correr el frontend en local y en el VPS) cuando un cambio toca comandos, Makefile, Docker, Nginx, config.json, puertos, usuarios del modo demo, empaquetado o requisitos del backend. Úsala al cerrar cualquier tarea que modifique alguno de esos archivos, y antes de hacer commit.
---

# Actualizar la guía de pruebas y despliegue

> **Responde siempre en español** (avisos, preguntas y resúmenes), según `AGENTS.md` §5.

`docs/guia-pruebas-y-despliegue.md` (en `docs/`; es la única excepción versionada de esa carpeta) es el recorrido paso a paso
para correr la web en local (Parte A) y publicarla en el VPS (Parte B). Debe describir **lo que
realmente hace el repositorio hoy**. Esta skill decide si un cambio la afecta y, si es así, la
actualiza **en el mismo commit**. Un cambio de esos archivos sin la guía actualizada no está
terminado (`AGENTS.md` §12 y §13).

## 1. Detectar si el cambio la afecta

Mira qué se modificó (`git status` y `git diff --stat`, incluidos los archivos sin seguimiento) y
cruza con la tabla **«Qué cambio obliga a actualizar esta guía»** del anexo de la propia guía.
Disparadores más comunes:

| Archivo o tema tocado | Por qué afecta |
|---|---|
| `Makefile` | comandos y objetivos que cita la guía (`instalar`, `dev`, `preview`, `e2e`, `paquete`…) |
| `docker-compose.yml`, `docker/Dockerfile` | puertos, servicios, perfiles, versiones de Node/Nginx, etapa `export` |
| `docker/nginx.conf` | el bloque de la plantilla de HestiaCP (B5) debe ser **idéntico** |
| `public/config.json`, `src/app/config.ts` | claves de `config.json` que se editan en cada servidor |
| `src/mocks/` o `src/app/router.ts` (rutas `meta.externa`) | usuarios, tokens y rutas del modo demo y de las páginas públicas |
| `package.json` (scripts, versiones de Playwright), `scripts/presupuesto.mjs` | pruebas y presupuesto de peso |
| `vite.config.ts` (`base`, `server`, puerto) | puertos y rutas de publicación |
| Un módulo que exige algo al servidor (WebSocket, cámara, HTTPS, cabeceras) o al backend (CORS, URL pública) | pasos B6, B7, A7 y problemas frecuentes |
| Forma de empaquetar, subir o publicar | Parte B completa |

Si el cambio es solo de lógica interna, estilos, pruebas o una pantalla que no altera nada de lo
anterior, **no toques la guía** y dilo en una línea («la guía no se ve afectada porque…»).

## 2. Actualizar

1. Lee el archivo completo antes de editar; modifica **solo** las secciones afectadas.
2. Contrasta cada dato con la fuente, nunca de memoria: comandos con `Makefile`, puertos con
   `docker-compose.yml` y `vite.config.ts`, claves con `src/app/config.ts`, usuarios del demo con
   `src/mocks/demo.ts` y la fila «Datos de prueba / demo» de `AGENTS.md` §3, rutas públicas con
   `src/app/router.ts`.
3. Si cambió `docker/nginx.conf`, copia el bloque nuevo tal cual a B5.
4. Mantén el tono: **usted**, pasos numerados, comandos listos para copiar, y el síntoma + causa
   + solución en las tablas de «Problemas frecuentes» cuando el cambio puede romper algo.
5. Si agregas un tipo de cambio que la tabla del anexo no contempla, agrégalo a esa tabla y a la
   de esta skill.
6. Si el cambio también afecta al backend (variable de entorno, puerto, CORS), no dupliques su
   guía: enlázala (`dad_copropiedad_back/docs/guia-pruebas-y-despliegue.md`) y cita solo lo que
   el frontend necesita.

## 3. Comprobar

- Cada comando de la guía existe: `make` lista los objetivos; no cites uno que no esté.
- Los fragmentos JSON de `config.json` son JSON válido y usan solo las claves de `ConfigApp`.
- Las rutas y tokens del demo existen en `src/mocks/` y `src/app/router.ts`.
- Si cambiaste pasos que se pueden ejecutar sin riesgo (A2, A5, A6), ejecútalos o al menos
  verifica con `make -n <objetivo>` que el objetivo se resuelve; informa lo que **no** pudiste
  probar (por ejemplo, la Parte B exige un VPS real).

## 4. Cerrar

Informa en el resumen: qué secciones de la guía cambiaron y por qué, o por qué no hizo falta.
Si la guía se actualizó, inclúyela en el mismo commit que el cambio que la motivó.
