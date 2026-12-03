# Valle del Mezquital: motion graphics

Son las 8 secuencias y el cierre de la sección **Motion graphics** del documento de testimonios. Los tiempos son los de la línea final (VO + testimonios, 6:20.96).

## Cómo usarlos en After Effects

Son 4 archivos, y todos van en la misma carpeta:

| Archivo | Qué es |
|---|---|
| `Graficos_Valle_Mezquital.mp4` | Todos los gráficos sobre negro. Dura lo mismo que la línea final (6:20.96) y cada gráfico ya está en su segundo. |
| `Graficos_Valle_Mezquital_matte.mp4` | La transparencia de esos gráficos (blanco = visible). |
| `colocar_en_after.jsx` | El script que los coloca. |
| `Preview_Valle_Mezquital_720p.mp4` | Para revisar los gráficos sin abrir After Effects. Lleva el reloj de la línea final. |

**Con el script:**
1. Abre el proyecto y entra a **«composición video valle mezquital»**.
2. Ve a **Archivo › Scripts › Ejecutar archivo de script…** y elige `colocar_en_after.jsx`.

El script hace lo siguiente:
- Alinea los gráficos con el video base.
- Aplica la transparencia exacta con Ajustar mate y Quitar mate de color.
- Pone un fondo negro solo mientras hay gráfico. Su intensidad se cambia en **MG · Control › Fondo (%)**, que vale 80 por defecto.

**Sin el script:**
1. Arrastra `Graficos_Valle_Mezquital.mp4` a la composición, arriba del video y empezando en 0:00.
2. Cambia su modo de fusión a **Trama** (*Screen*).

Durante los testimonios 2 (03:01.2–03:07.5) y 7 (04:15.7–04:28.6) el gráfico ya viene en negro, así que no se ve.

| Secuencia | Entra | Sale |
|---|---|---|
| 1 · La cuenca cerrada y la salida al norte | 00:01.9 | 00:50.6 |
| 2 · El riego y la cosecha que regresa | 01:04.0 | 01:19.7 |
| 3 · El expediente | 01:27.6 | 02:16.1 |
| 4 · Tula, 2021 | 02:26.7 | 02:48.1 |
| 5 · Las dos funciones y Atotonilco | 02:52.3 | 03:21.3 |
| 6 · Lo que no se ve | 03:22.4 | 03:49.4 |
| 7 · El ciclo | 04:10.4 | 04:45.6 |
| 8 · La zona metropolitana | 05:12.4 | 05:29.6 |
| Cierre «Valle del Mezquital, Hidalgo. 2026.» | 06:12.5 | 06:20.96 |

## Sistema visual

- **Un solo mapa en relieve.** Está hecho con líneas de latitud sobre elevación real, con datos Terrarium de AWS Open Data. Se reutiliza en las secuencias 1, 2, 4 y 8. Las líneas de las secuencias 3, 5, 6 y 7 (suelo, caudal, subsuelo y ciclo) siguen el mismo lenguaje.
- **Código de color fijo.**
  - Ocre: agua residual.
  - Azul claro: agua tratada.
  - Verde: riego y cosecha.
  - Rojo: solo los 7 pozos.
  - Azul grisáceo: los antiguos lagos de la Cuenca.
- **Tipografía.** Todo va en Montserrat (variable, de 200 a 700).
- **Fuente de cada dato.** Va pequeña, abajo a la izquierda. Hay un rótulo por movimiento, como pide el documento.

## Datos y decisiones que conviene revisar

- **ZMVM 2026.** Según Milenio y el DOF del 25-08-2026, entran 7 municipios de Hidalgo: Tula de Allende, Tepeji del Río, Atitalaquia, Tlaxcoapan, Atotonilco de Tula, Tolcayuca y Villa de Tezontepec. También entra Huitzilac, de Morelos. La frontera nueva usa esa lista, y se iluminan los tres municipios que nombra la VO.
- **Presa Endhó.** Está en **Tepetitlán**, que no entra a la ZMVM. El documento dice que la frontera «abarca la ruta del túnel y la presa». En el mapa la frontera sí llega a la salida del túnel, en Atotonilco de Tula, pero la presa queda justo afuera, porque así es la geografía.
- **Túnel Emisor Oriente.** Los extremos son reales: el norte de la zona urbana (Ecatepec) y la salida al río en Atotonilco de Tula. El trazo intermedio es esquemático.
- **Desagüe de 1607.** El corte del borde norte cae en el punto donde el relieve desborda la Cuenca, que es Huehuetoca, el sitio histórico del desagüe.
- **Antiguos lagos.** Son la zona de la Cuenca bajo ~2,240 m. Es una aproximación de los lagos a partir del relieve.
- **Territorio hñähñu.** Es un sombreado difuso sobre los municipios del valle, sin borde duro. No es un límite oficial.
- **7 pozos.** Aparecen como conteo junto al mapa, no sobre él, porque las fuentes no dan su ubicación.
- **Maíz y alfalfa.** Los dos tonos son un patrón de parcelas. No representan proporciones, porque no hay dato.
- **Opcionales no incluidos.** No están el Gran Canal, la escala del INEGI ni las marcas de 7–8 m y 20 m. Se pueden agregar.

## Volver a generar

Las fuentes y los cálculos viven en el código.

- `data/setup_data.sh` descarga los datos públicos y construye el paquete geográfico en `build/mezquital/geo`.
- `engine/` es el motor: Canvas 2D en Chromium headless, determinista por tiempo (`renderAt(t)`).
  - `./render.sh [s1 …]` genera los `MG_<id>_fill.mp4` y `MG_<id>_matte.mp4`. Necesita Node, Playwright y ffmpeg.
  - `MODE=prores ./render.sh` genera ProRes 4444 con alfa, en archivos muy pesados.
  - `DPR=2` genera 4K.
  - `./full.sh` une las secuencias en los dos videos de la línea completa.
  - `./preview.sh` genera el preview de la línea final.
  - `ae/colocar_por_secuencia.jsx` coloca los archivos por secuencia (`MG_<id>_fill/_matte.mp4`), por si se quieren mover por separado.
- Para revisar un instante: `node capture.cjs stills <carpeta> 12.5,30 1 1` (el último 1 pone fondo oscuro).
