# NyxFriends

**NyxFriends** es una aplicación de escritorio en desarrollo creada por **TheNyxorion** para jugar **Minecraft Java Edition** con amigos mediante servidores hosteados localmente, sin necesidad de contratar servicios en la nube ni lidiar con configuraciones manuales de red.

El objetivo de la aplicación es funcionar como un panel de control directo: descargar el `.jar` oficial de la versión seleccionada, gestionar la ejecución del servidor en segundo plano y generar automáticamente un alias funcional como IP para que otros jugadores puedan conectarse sin complicaciones.

> **Nota sobre arquitectura y uso de IA:** Actualmente el proyecto cuenta con la **interfaz gráfica (UI)**, la cual fue generada con apoyo de **inteligencia artificial** como base visual para ahorrar tiempo, ya que el diseño frontend no es mi enfoque principal. Todo el **backend y la lógica de sistema en Rust** (manejo de subprocesos, descarga de binarios, red y generación de alias) está siendo diseñado y programado desde cero por **TheNyxorion** como núcleo del proyecto.

---

## Arquitectura planeada (Cómo funcionará)

1. **Selección y descarga:** El usuario elige la versión de Minecraft Java deseada y el backend en Rust descarga automáticamente el archivo `server.jar` correspondiente.
2. **Inicialización del entorno:** Se preparan los archivos base necesarios (como la aceptación del `eula.txt` y la estructura de directorios) para levantar la instancia sin intervención manual.
3. **Generación de alias:** Al iniciar el servidor, NyxFriends crea y vincula un alias legible que funciona como dirección IP para compartir con otros jugadores.
4. **Control de ejecución:** El proceso de Java se supervisa desde Rust, enviando salidas de consola y estado en tiempo real hacia la interfaz mediante comandos e integración con Tauri.

---

## Características proyectadas

- **Descarga automatizada de versiones:** Obtención directa del `.jar` del servidor según la versión indicada.
- **Alias dinámico como IP:** Conexión simplificada para amigos sin necesidad de compartir direcciones IP numéricas ni configurar redirección de puertos manualmente.
- **Panel de control esencial:** Encendido, apagado, monitoreo básico del estado y lectura de consola del servidor.
- **Bajo consumo de recursos:** Construido sobre **Tauri** y **Rust** para evitar la sobrecarga de memoria típica de aplicaciones basadas en Electron.

---

## Stack tecnológico

| Capa | Tecnología | Rol en el proyecto |
| :--- | :--- | :--- |
| **Backend / Core** | **Rust** | Gestión de subprocesos, descargas HTTP, manejo de archivos, túnel/alias y lógica del servidor *(en desarrollo)*. |
| **Bridge / Runtime** | **Tauri** | Comunicación IPC entre el backend en Rust y la ventana nativa de escritorio. |
| **Frontend (UI)** | **HTML, CSS, JS** | Interfaz visual del panel de control *(prototipo generado con IA y escogido por su facilidad)*. |

---

## Estado del proyecto

**Estado actual:** `Pre-Alpha / Prototipo de UI (Backend en desarrollo)`

- [x] Maqueta y estructura visual de la interfaz (HTML, CSS, JS).
- [ ] Estructura base y comandos IPC en Rust + Tauri.
- [ ] Descarga automática del `.jar` de servidor según versión.
- [ ] Generación automática de alias para conexión de jugadores.
- [ ] Controles funcionales de encendido, apagado y consola en vivo.
- [ ] Edición visual de `server.properties` desde el panel.
- [ ] Gestión integrada de plugins/mods y carpetas del mundo.
- [ ] Sistema de respaldos automáticos (backups) y perfiles múltiples.

---

## Objetivos prinicipales

**Objetivos:** 

- [ ] Agregar soporte solo de momento a paper agregamdo su descarga de su .jar.
- [ ] Iniciando y probando la ejecucion del servidor de paper en local.
- [ ] Poner el server en ip publica (posiblemente usando un alibreria para su alias).
- [ ] Probarlo con otras personas.
      
**Si todo sale bien sigue:** 
- [ ] Expandir el soporte a mas servidores .
- [ ] Hacer ultimos tests.
- [ ] Publicar la alpha 0.1.0.

---

## Testeos

**Testeos::** 

- [ ] El json se crea y guarda la informacion de los servidores correctamente.
- [ ] Se descarga los .jars correctamente.
- [ ] Se ejecuta el .jar y inicia el servidor con las configuraciones puestas desde la iu correctamente.
- [ ] Se abre a ip publica y se genera el alias de forma automatica.
- [ ] Se puede tener mas de un servidor sin problemas en el json.
- [ ] La ui responde correctamente.
- [ ] Se puede realizar la conexion entre amigos premiums y no premiums.

---


## Compatibilidad de plataformas (Objetivo)

NyxFriends está siendo desarrollado para funcionar de forma nativa en **Windows** y **Linux**:

| Sistema Operativo | Estado | Formato objetivo (Releases) | Notas |
| :--- | :--- | :--- | :--- |
| **Windows 10 / 11 (x64)** | Planeado | `.msi` / `.exe` | Requerirá WebView2 (incluido por defecto en Windows 10/11). |
| **Linux (x64)** | En desarrollo | `.AppImage` / `.deb` | Entorno principal de desarrollo (Arch/CachyOS y Debian/Ubuntu). |

---

## Compilación desde el código fuente

> **Aviso:** Al encontrarse en fase inicial de desarrollo, actualmente solo se encuentra disponible el entorno de interfaz y estructura base. Aún no hay instaladores funcionales publicados en *Releases*.

### Dependencias previas

- **Rust y Cargo** (última versión estable recomendada).
- **Java (JDK/JRE 17 o 21)** para ejecutar las instancias de Minecraft.
- **Dependencias nativas de Tauri en Linux:**
  - **Arch / CachyOS:**
    ```bash
    sudo pacman -S --needed webkit2gtk-4.1 base-devel curl wget file openssl appmenu-gtk-module libappindicator-gtk3 librsvg
    ```
  - **Ubuntu / Debian:**
    ```bash
    sudo apt update && sudo apt install -y libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev
    ```

### Ejecutar en modo desarrollo

```bash
git clone [https://github.com/The-Nyxorion11/NyxFriends.git](https://github.com/The-Nyxorion11/NyxFriends.git)
cd NyxFriends

# Ejecutar ventana de desarrollo
cargo tauri dev
