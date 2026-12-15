# Instalador Electron

Esta aplicación de escritorio carga directamente `https://parroquia.onrender.com`.
No compila ni incluye el frontend; requiere conexión a internet.

## Crear el instalador para Windows

Desde la raíz del repositorio, ejecuta:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\electron\build-installer.ps1
```

El instalador se genera en `electron/release/Sistema Parroquial-Setup-1.0.0-x64.exe`.
El script firma el archivo con un certificado autofirmado temporal. La firma queda
en el instalador, pero Windows no considera confiable ese certificado y puede
mostrar la advertencia de editor desconocido. Para distribución pública sin esa
advertencia se necesita un certificado de firma de código emitido por una entidad
de confianza; no se guarda ninguna clave privada en el repositorio.

La ventana principal muestra la página remota en una ventana nativa de Electron,
sin barra de direcciones ni menú del navegador. Los enlaces de Google Calendar
abren una segunda ventana Electron sin controles de navegador.
