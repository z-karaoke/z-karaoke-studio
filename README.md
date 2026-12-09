# Z Karaoke Studio

Editor de karaokes para Windows hecho a la medida de **Z Karaoke** (Rioja, Perú).
Separa la voz con IA, sincroniza la letra sílaba por sílaba, aplica la línea gráfica del
Manual de marca 2026 y exporta MP4 para YouTube, TikTok y Reels.

## Instalar (Windows 10/11, 64 bits)

1. Descarga `ZKaraokeStudio-Setup-x.y.z.exe` de la sección **Releases** del repositorio
   (o de **Actions → Instalador Windows → Artifacts** para la última compilación).
2. Ejecútalo. Si Windows muestra "Windows protegió tu PC", pulsa **Más información → Ejecutar de todas formas**
   (el programa no tiene firma comercial).
3. Abre **Z Karaoke Studio** desde el escritorio. La primera vez que separes voz o transcribas,
   la app descarga los modelos de IA (una sola vez; luego funciona sin internet).

Los proyectos se guardan en `Documentos\Z Karaoke Studio\<Artista - Canción>\` y los videos en su carpeta `exports`.

## Cómo se hace un karaoke

1. **Archivos**: canción original (con voz), tu pista instrumental (opcional) y fondo (marca Z, video o imagen).
   Pulsa **Separar voz**.
2. **Letra**: pégala o pulsa **Transcribir con IA** (español / inglés). Un renglón = una línea en pantalla.
   Corrige el silabeo con barras (`co/ra/zón`) o evita dividir con `~` (`~amor`). Pulsa **Aplicar letra**.
3. **Sincronía**: **Sincronizar automáticamente** y luego corrige:
   - En la línea de tiempo: arrastra sílabas, estira sus bordes, mueve líneas completas.
   - Con **Tap**: mantén la barra espaciadora mientras suena cada sílaba (a 0.5x–1x). Esc para parar.
   - Ctrl+Z deshace. Espacio reproduce/pausa. Doble clic en una sílaba la escucha.
4. **Estilo**: viene con el estilo del manual (Rubik Black, crema → amarillo, contorno noche, logo arriba a la
   derecha, portada de 5 s). Todo es ajustable. Modo dueto: elige Voz 1 / Voz 2 / Ambos en cada línea.
5. **Exportar**: 1080p horizontal, 1080p vertical (TikTok/Reels), 2K y 4K. Puedes marcar varios a la vez.

## Para desarrolladores

- `npm install` y `pip install -r engine/requirements.txt` (Python 3.11+).
- `npm run dev` abre la app con recarga en caliente (usa `ZK_PYTHON` para elegir el intérprete de Python).
- `npm test` pruebas de silabeo, layout y ASS. `node scripts/smoke-render.mjs` prueba FFmpeg + libass.
- `scripts/e2e.mjs` prueba de punta a punta con Playwright (Linux: `xvfb-run node scripts/e2e.mjs`).
- El instalador lo compila GitHub Actions (`.github/workflows/build-windows.yml`) en cada push a `main`;
  una etiqueta `v*` publica una Release.

Arquitectura: Electron + React (interfaz), motor Python empaquetado con PyInstaller (separación MDX-Net en ONNX,
faster-whisper int8 en CPU) y render con FFmpeg + subtítulos ASS con relleno `\kf`.
Fuentes Rubik, Lilita One y Kaushan Script bajo licencia SIL OFL (ver `assets/fonts`).
