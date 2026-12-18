# CFO Personal — Tesorería Pro

Aplicación web progresiva (PWA) **100% responsive** (priorizada para smartphone y optimizada para desktop) para el control total de tu flujo de caja en Soles Peruanos (`S/`), tarjetas de débito/crédito, auditoría pre-gasto y sincronización en la nube vía GitHub Gist.

## Despliegue rápido en GitHub Pages
1. Crea un repositorio en GitHub (ej. `tesoreria-cfo`).
2. Sube los archivos de esta carpeta (`git push -u origin main`).
3. En GitHub: **Settings → Pages → Source: Deploy from a branch → Branch: `main` / `(root)`**.
4. Abre la URL de GitHub Pages desde tu smartphone y selecciona **"Agregar a pantalla de inicio"** para usarla como app nativa.

## Sincronización entre Smartphone y PC
1. En GitHub: **Settings → Developer settings → Personal access tokens (classic)** → genera un token con el permiso `gist`.
2. En la app ve a **Reportes & Sync**, pega tu token y presiona **Subir a Nube**.
3. Copia el **Gist ID** generado en tu celular junto con el token y presiona **Descargar de Nube**.
