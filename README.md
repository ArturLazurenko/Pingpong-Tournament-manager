# 🏓 PingPong Manager

Administrador de torneos de ping pong con interfaz oscura moderna, disponible para **escritorio (Windows / Python)** y **celular Android (`.apk`)**. Permite gestionar participantes, fases de liga (todos contra todos) y eliminación directa (llaves), programar horarios, calcular tablas de posiciones y exportar tarjetas en **PNG** listas para compartir.

---

## Descargas

### 📱 Versión Android (`.apk`)
* **Descarga directa (última compilación automática):**
  [`PingPongManager.apk`](https://github.com/ArturLazurenko/Pingpong-Tournament-manager/releases/download/android-latest/PingPongManager.apk)
* **Todas las versiones / Releases:**
  [GitHub Releases](https://github.com/ArturLazurenko/Pingpong-Tournament-manager/releases)

**Requisitos e instalación en Android:**
1. Requiere **Android 7.0 (API 24)** o superior.
2. Descarga `PingPongManager.apk` en tu teléfono y ábrelo.
3. Si Android lo solicita, habilita **"Instalar apps desconocidas"** para tu navegador o gestor de archivos.

> **Nota sobre compilación automática:** Cada `push` a la rama `main` ejecuta el flujo de GitHub Actions [`.github/workflows/build-apk.yml`](.github/workflows/build-apk.yml), compila el APK con Gradle y actualiza el enlace de descarga en Releases.

### 💻 Versión de Escritorio (Windows `.exe`)
* El ejecutable compilado para Windows se encuentra en [`dist/PingPongManager.exe`](dist/PingPongManager.exe) (y en el tag [`ejecutable`](https://github.com/ArturLazurenko/Pingpong-Tournament-manager/releases/tag/ejecutable)).

---

## Características principales

* **Múltiples torneos e intercambio PC ↔ Celular:**
  * Guardado automático local en ambos dispositivos.
  * Exportación e importación de archivos **`.pingpong`** totalmente compatibles entre la versión de escritorio y la app Android.
* **Participantes (hasta 50 por torneo):**
  * Alta individual o carga masiva (`Nombre, Apodo` por línea).
  * Color personalizado, **8 escudos integrados** (`star`, `bolt`, `ball`, `paddle`, `crown`, `diamond`, `heart`, `target`) o **imagen personalizada** subida desde el dispositivo.
  * Incorporación de nuevos jugadores a mitad de torneo con reacomodo automático de jornadas o asignación en lugares `BYE`.
* **Fases encadenables:**
  * **Tabla (todos contra todos / Round-Robin):** simple o ida y vuelta, descanso automático cuando hay número impar de participantes, edición/intercambio de cruces en la jornada y re-sorteo de partidos pendientes sin alterar los ya jugados.
  * **Llaves (eliminación directa):** siembra automática con `BYE` en primera ronda, avance automático de ganadores, partido opcional por el **3er lugar** y aviso antes de modificar resultados con rondas posteriores dependientes.
  * Posibilidad de crear una nueva fase con todos los jugadores o con los **mejores N** de la tabla general o de una fase previa.
* **Fechas y horarios:**
  * Generación automática de fechas por intervalo de días, minutos entre partidos y número de mesas simultáneas.
  * Desplazamiento rápido de fechas pendientes en días (`±`).
* **Tabla de posiciones y puntuación:**
  * **Victoria:** `3 pts` · **Derrota presentándose:** `1 pt` · **No se presentó (W.O.):** `0 pts`.
  * **Criterio de desempate:** Puntos (`PTS`) → Puntos a favor (`PF`) → Diferencia de puntos (`DIF`) → Orden alfabético.
  * Vista por fase o tabla general (con opción de incluir resultados de llaves).
* **Exportación a imagen PNG:**
  * Genera imágenes compactas de la **tabla**, los **partidos** (por jornada, todas o solo pendientes), **llaves** o **tabla + partidos**.
  * En Android se guardan directo en **Galería (`Pictures/PingPongManager`)** o se comparten mediante el menú nativo del sistema (WhatsApp, Telegram, etc.).

---

## Estructura del proyecto

```text
Pingpong-Tournament-manager/
├── app.py                        # Interfaz gráfica de escritorio (CustomTkinter)
├── logic.py                      # Lógica de torneos, emparejamientos, llaves y tablas (Python)
├── render.py                     # Generación de tarjetas e imágenes PNG (Pillow)
├── requirements.txt              # Dependencias Python de escritorio
├── PingPongManager.spec          # Configuración de PyInstaller para .exe
├── build_exe.bat                 # Script para compilar dist/PingPongManager.exe en Windows
├── build_apk.sh                  # Script local para compilar el APK en Linux/macOS
├── .github/
│   └── workflows/
│       └── build-apk.yml         # Compilación y publicación automática del APK en GitHub
└── android/                      # Proyecto Android nativo (Gradle + WebView + puente nativo)
    ├── build.gradle
    ├── settings.gradle
    └── app/
        ├── build.gradle
        └── src/main/
            ├── AndroidManifest.xml
            ├── java/com/pingpong/manager/
            │   └── MainActivity.java     # WebView, selector de archivos, MediaStore y Share
            └── assets/www/
                ├── index.html            # Entrada de la app móvil
                ├── styles.css            # Diseño oscuro adaptado a pantallas táctiles
                ├── logic.js              # Lógica de torneos (paridad 1:1 con logic.py)
                ├── render.js             # Exportación a PNG con Canvas (paridad con render.py)
                └── app.js                # UI móvil interactiva
```

---

## Ejecutar y compilar desde el código fuente

### 1. Escritorio (Python)

Requisitos: **Python 3.10+** (con Tkinter disponible en el sistema).

```bash
pip install -r requirements.txt
python app.py
```

Para generar el ejecutable de Windows (`dist\PingPongManager.exe`), ejecuta en Windows:

```bat
build_exe.bat
```

Los torneos de escritorio se guardan automáticamente en `~/PingPongManager/torneos/*.json`.

### 2. Android (`.apk`)

#### Opción A: Compilación automática en GitHub (recomendada)
1. Sube tus cambios a la rama `main` (`git push origin main`).
2. Ve a la pestaña **Actions** → **Build Android APK** en GitHub o descarga el archivo directamente desde **Releases** (`PingPongManager.apk`).

#### Opción B: Compilación local
Requisitos: **JDK 17**, **Android SDK (API 34)** y **Gradle 8.7+**.

```bash
./build_apk.sh
```

El archivo generado quedará en `dist/PingPongManager.apk`.

> **Vista previa rápida sin emulador:** Puedes abrir [`android/app/src/main/assets/www/index.html`](android/app/src/main/assets/www/index.html) en cualquier navegador moderno para probar la interfaz móvil en PC.

---

## Formato de archivo `.pingpong`

Tanto la versión de escritorio como la de Android utilizan el mismo esquema JSON (`"app": "PingPongManager", "version": 1`), por lo que puedes iniciar un torneo en la computadora, exportar el archivo `.pingpong`, abrirlo en el celular durante el evento y devolverlo después a la PC.
