# SoccerBot RD

**Diseño de robot de fútbol RoboCupJunior de bajo costo con gemelo digital en Webots**

> Entregable académico — Instituto Tecnológico de las Américas (ITLA)
> Tecnólogo en Inteligencia Artificial · Robótica Inteligente
> Cristian Carrera · Matrícula 2024-1932 · Docente: Rina Familia
> Área de trabajo: **Robótica Lúdica** · Alcance: diseño y simulación

---

## ▶ Probar el sistema

### **[criscarr26.github.io/soccerbot-rd/simulador](https://criscarr26.github.io/soccerbot-rd/simulador/)**

El simulador corre en el navegador. Sin instalar, sin descargar, sin servidor. De ahí salen todas las cifras de la sección *Protocolo de validación*, y se pueden reproducir.

---

## Contenido del repositorio

| Recurso | Qué es |
|---|---|
| [`simulador/index.html`](simulador/index.html) | **Simulador del sistema de control.** Se abre con doble clic en cualquier navegador, sin instalar nada. Ejecuta los algoritmos descritos en la sección 5 de este documento. |
| [`informe/Reporte5_SoccerBot-RD_Proyecto_Completo.html`](informe/Reporte5_SoccerBot-RD_Proyecto_Completo.html) | **Informe completo del proyecto.** Consolida los cinco reportes de la asignatura. Se imprime a PDF desde el navegador. |
| `README.md` | Documento de diseño resumido (este archivo). |

El simulador implementa el centroide ponderado del anillo infrarrojo, el filtro complementario de rumbo, el PID con anti-windup, la ley de aproximación curva, la máquina de estados de estrategia y la asignación de rol por proximidad. Incluye un equipo rival con aproximación directa que sirve de línea base, y un árbitro automático que aplica la regla de falta de progreso.

Controles: alternar entre aproximación curva y directa, visualizar el anillo IR, seguir al atacante, acelerar hasta 4x y reiniciar el partido. Las métricas se acumulan en vivo.

---

## 1. Problema

La barrera dominante de la robótica lúdica no es técnica sino económica. Un robot de la categoría Soccer de RoboCupJunior con especificación competitiva —tracción omnidireccional, pateador de solenoide, anillo IR, brújula digital— cuesta entre **US$400 y US$800** por unidad, y un equipo requiere al menos dos. Para la mayoría de los centros educativos públicos de República Dominicana ese monto es prohibitivo.

Este diseño no busca el mejor robot posible, sino **el robot más capaz que quepa dentro de una restricción económica dura**, acompañado de un gemelo digital que permita desarrollar estrategia sin disponer del hardware.

**Costo alcanzado: US$81 en materiales.**

---

## 2. Requisitos

| ID | Requisito | Verificación |
|----|-----------|--------------|
| R1 | Costo de materiales < US$120 | Lista valorizada — US$81 |
| R2 | Envolvente RCJ: 220 mm de diámetro y altura | Plano de disposición |
| R3 | Masa < 1.1 kg (categoría Lightweight) | Suma de masas de la BOM |
| R4 | Resolución angular del balón no peor de 45° | Anillo de 8 receptores + centroide |
| R5 | Lazo de control a 100 Hz sin pérdida de plazos | Análisis de planificabilidad FreeRTOS |
| R6 | Coordinación inalámbrica con un segundo robot | Enlace ESP-NOW, canal por equipo |
| R7 | **Paridad cinemática con el modelo simulado** | Misma interfaz de actuación en ambos |

R7 condiciona todo lo demás: si el robot físico y el simulado no comparten estructura cinemática, la estrategia desarrollada en simulación no transfiere y el gemelo digital pierde su valor.

---

## 3. Arquitectura

![Arquitectura por capas](figs/fig1_bloques.jpg)

Cuatro capas. La separación entre energía y el resto no es descriptiva: corresponde a una separación física de rieles. Los transitorios de conmutación de los puentes H, con picos de varios amperios al invertir el sentido de giro, no deben propagarse al riel que alimenta los ADC ni al bus I2C.

### Interconexión a nivel de pin

![Interconexión](figs/fig2_interconexion.jpg)

---

## 4. Componentes y decisiones

### Controlador — ESP32-S3-WROOM-1

| Criterio | ESP32-S3 | Arduino Nano | RP2040 |
|---|---|---|---|
| Núcleos / frecuencia | 2 × 240 MHz | 1 × 16 MHz | 2 × 133 MHz |
| SRAM | 512 KB | 2 KB | 264 KB |
| Inalámbrico nativo | WiFi + BLE + ESP-NOW | No | WiFi sin ESP-NOW |
| Conteo de encoder | PCNT en hardware | Interrupciones | PIO |
| Costo | US$8 | US$4 | US$7 |

El ATmega328P se descarta por una razón cuantificable: muestrear 8 receptores a 200 Hz, leer tres dispositivos I2C, contar dos encoders en cuadratura y cerrar un PID a 100 Hz no cabe en 16 MHz sin perder plazos.

### Tracción — diferencial, no omnidireccional

La omnidireccional eliminaría la restricción no holónoma y permitiría desplazamiento lateral — ventaja real al perseguir un balón en movimiento. Se descarta por dos motivos concurrentes:

1. Cuadruplica motores y ruedas especiales: **~US$60 adicionales**, la mitad del presupuesto total.
2. Rompe R7: los robots del simulador son diferenciales.

La **aproximación curva** (sección 5) es la compensación algorítmica de esa limitación mecánica.

### Otras selecciones

| Componente | Elegido | Descartado | Criterio |
|---|---|---|---|
| Balón IR | 8 × TSSP58038 | 16 receptores | Duplicaba costo y tiempo de barrido; el centroide interpola |
| Rumbo | MPU-6050 + QMC5883L | BNO055 | US$5 vs US$25; la fusión se hace por software |
| Distancia | 4 × VL53L0X | HC-SR04 | Evita eco múltiple entre muros e interferencia acústica entre 6 robots |
| Potencia | TB6612FNG | L298N | Caída de 0.5 V vs 2 V: recupera ~20 % de energía sobre 7.4 V |
| Pateador | Placa cóncava | Solenoide | Presupuesto; además preserva paridad con el simulador |

### Lista de materiales

| # | Componente | Cant. | Unit. | Subt. |
|---|---|---|---|---|
| 1 | ESP32-S3-WROOM-1 DevKit | 1 | 8.00 | 8.00 |
| 2 | Receptor IR TSSP58038 | 8 | 1.50 | 12.00 |
| 3 | MPU-6050 | 1 | 3.00 | 3.00 |
| 4 | QMC5883L | 1 | 2.00 | 2.00 |
| 5 | VL53L0X | 4 | 3.00 | 12.00 |
| 6 | Motor N20 6 V 300 rpm c/ encoder | 2 | 7.00 | 14.00 |
| 7 | Driver TB6612FNG | 1 | 3.00 | 3.00 |
| 8 | Batería LiPo 2S 1000 mAh | 1 | 10.00 | 10.00 |
| 9 | Convertidor MP1584 | 1 | 2.00 | 2.00 |
| 10 | Ruedas 42 mm + 2 ruedas locas | 1 | 4.00 | 4.00 |
| 11 | Chasis PLA + torncelería | 1 | 6.00 | 6.00 |
| 12 | PCB perforada, cableado, fusible | 1 | 5.00 | 5.00 |
| | **TOTAL** | | | **81.00** |

El margen del 32 % sobre el objetivo es intencional: absorbe sobrecosto de importación y reposición de componentes dañados, que en robótica escolar es gasto recurrente, no eventualidad.

---

## 5. Control

### Arquitectura concurrente

![Tareas FreeRTOS](figs/fig4_tareas.jpg)

Siete tareas con periodo y prioridad fijos. La adquisición se ancla al núcleo 0 y el control al núcleo 1, para que una lectura I2C bloqueante no retrase el lazo de control.

La comunicación inter-tarea usa `xQueueOverwrite` (buzón de longitud 1, semántica de valor más reciente). Se descarta la cola FIFO clásica: acumularía lecturas obsoletas y un lazo a 10 ms consumiría muestras ya inválidas, introduciendo retardo variable en el PID.

**Planificabilidad:** utilización estimada del 41 % en el núcleo 0 y 28 % en el núcleo 1, ambas por debajo de la cota de Liu–Layland de 0.72 para cuatro tareas.

### Estimación del ángulo del balón

![Anillo IR](figs/fig3_anillo_ir.jpg)

Centroide angular ponderado por intensidad:

$$\hat{\theta}_{bal} = \mathrm{atan2}\left(\sum_{i=0}^{7} s_i \sin\phi_i,\ \sum_{i=0}^{7} s_i \cos\phi_i\right)$$

Frente a seleccionar el sensor de mayor lectura, esta formulación **interpola de forma continua** entre receptores adyacentes: en lugar de saltos discretos de 45° la estimación varía suavemente, evitando oscilaciones cuando el balón se sitúa justo entre dos sensores. Resolución efectiva cercana a 10° con solo 8 sensores — procesamiento sustituyendo densidad de hardware.

### Fusión de rumbo

$$\theta_k = \alpha\left(\theta_{k-1} + \omega_z\,\Delta t\right) + (1-\alpha)\,\theta_{mag}$$

Con $\alpha = 0.98$ y periodo de 10 ms, la constante de tiempo es ~0.5 s: el giroscopio gobierna la dinámica rápida, el magnetómetro corrige la deriva lentamente. Se prefiere al Kalman por costo computacional y porque no exige un modelo estadístico del ruido que en la práctica no se conoce.

### Regulación de rumbo

$$u_k = K_p e_k + K_i \sum_{j=0}^{k} e_j \Delta t + K_d \frac{e_k - e_{k-1}}{\Delta t}$$

$$\omega_R = \frac{v^{*} + u}{r}, \qquad \omega_L = \frac{v^{*} - u}{r}$$

El error se envuelve al intervalo $[-\pi, \pi]$. Sin envolvimiento, un error real de 10° que cruce el origen se interpretaría como 350° y el robot giraría en sentido contrario.

El término integral usa saturación condicional: al alcanzar el límite del actuador, la integración se congela. Sin anti-windup, un bloqueo contra un muro acumularía un integral enorme que al liberarse produciría un giro violento — fallo característico de PID ingenuos en robótica móvil.

### Aproximación curva al balón

$$\theta^{*} = \theta_{bal} + \gamma\,\mathrm{sgn}(\theta_{bal})\,e^{-d/d_0}$$

Dirigirse directamente al balón es la estrategia intuitiva y también la incorrecta: si el robot llega desde el lado equivocado, lo empuja hacia su propia portería. Lejos del balón el término exponencial vale ~1 y el robot describe un arco amplio; al acercarse, decae y la trayectoria converge ya alineada con la portería rival.

### Máquina de estados

```
BUSQUEDA → APROXIMACION → ALINEACION → EMPUJE
    ↑                                       │
    └────── RECUPERACION ← DEFENSA ←──────┘
```

### Tarea de movimiento

```c
void task_motion(void *arg) {
    TickType_t last = xTaskGetTickCount();
    const TickType_t PERIOD = pdMS_TO_TICKS(10);   /* 100 Hz */
    pid_t pid = pid_init(KP, KI, KD, U_MIN, U_MAX);
    robot_state_t st;
    setpoint_t sp;

    for (;;) {
        xQueuePeek(q_state,    &st, 0);     /* buzon: valor mas reciente */
        xQueuePeek(q_setpoint, &sp, 0);

        if (st.fault != FAULT_NONE) {       /* inhibicion por seguridad */
            motors_brake();
            pid_reset(&pid);
            vTaskDelayUntil(&last, PERIOD);
            continue;
        }

        float e = wrap_pi(sp.heading - st.heading);
        float u = pid_update(&pid, e, DT); /* anti-windup interno */

        float w_r = (sp.speed + u) / WHEEL_RADIUS;
        float w_l = (sp.speed - u) / WHEEL_RADIUS;

        motors_set_velocity(w_l, w_r);
        vTaskDelayUntil(&last, PERIOD);    /* periodo sin deriva */
    }
}
```

`vTaskDelayUntil` y no `vTaskDelay`: el primero fija el periodo respecto al despertar anterior y no acumula deriva; el segundo introduce retardo relativo al final de la ejecución y desplaza el periodo real según el tiempo de cómputo.

---

## 6. Modelado y simulación

**Herramienta: Webots** (Apache 2.0, motor de física ODE). Criterios: simulación dinámica con colisiones y fricción, controladores en Python, y es la base de SoccerSim y Roboliga Virtual — el modelo puede insertarse en un mundo de competencia ya validado.

| Nodo Webots | Cant. | Corresponde a |
|---|---|---|
| `Solid` + `Physics` | 1 | Chasis, 0.85 kg |
| `HingeJoint` + `RotationalMotor` | 2 | Motores N20 |
| `PositionSensor` | 2 | Encoders |
| `DistanceSensor` (infra-red) | 8 | Anillo TSSP58038, ruido 5 % |
| `DistanceSensor` (laser) | 4 | VL53L0X, 0.03–2.0 m |
| `Compass` + `InertialUnit` | 1 c/u | QMC5883L + MPU-6050 |
| `Emitter` / `Receiver` | 1 c/u | Enlace ESP-NOW |
| `GPS` | 1 | **Solo depuración — deshabilitado en competencia** |

> El nodo GPS merece aclaración metodológica. Webots permite acceder a la posición exacta del robot, información que el hardware real no posee. Incluirla en el controlador de competencia produciría una estrategia que funciona en simulación y falla por completo en el robot físico. Imponerse en simulación las mismas limitaciones de observabilidad del hardware es la condición necesaria para que el gemelo digital tenga valor predictivo.

### Protocolo de validación y resultados

> **Entorno de las medidas.** Las cifras siguientes proceden del simulador incluido en [`simulador/`](simulador/index.html), que ejecuta la misma pila de control, el mismo modelo de anillo con ruido y la misma cinemática diferencial, con integración a paso fijo de 10 ms. No proceden de Webots ni de hardware. Portar el controlador ya sintonizado al PROTO de Webots queda como trabajo futuro.

**20 partidos de 20 minutos por configuración**, semillas fijas y reproducibles, 415 saques con posición inicial aleatoria, 10 209 contactos con el balón y 2 399 597 ciclos de control.

| Métrica | Criterio | SoccerBot RD | Línea base | Sin curva |
|---|---|---|---|---|
| Tiempo de captura | Inferior a la línea base | **2.92 s ± 0.84** | 3.81 s | 4.09 s |
| Error lateral RMS en el golpeo | < 8 cm | **9.96 cm** ❌ | 10.68 cm | 10.92 cm |
| Tasa de autogol | < 5 % | **2.40 %** | 8.47 % | 13.16 % |
| Goles por partido | Diferencia positiva | **17.10** | 3.05 | 3.70 |
| Pérdidas de plazo del lazo | Cero en 10 min | **0** en 2 399 597 ciclos | | |

La columna **Sin curva** es una ablación controlada: el mismo robot con la aproximación curva desactivada y todo lo demás fijo. Es la única comparación del conjunto que admite lectura causal directa, y muestra que la ley de la sección *Aproximación curva* reduce la tasa de autogol de **13.16 % a 2.40 %**, a menos de la quinta parte.

**Cuatro de los cinco criterios se cumplen. El error lateral no**, y no se reajustó el umbral para que encajara. El análisis del incumplimiento identificó la causa: el modelo de contacto permite empujar el balón desde cualquier punto del perímetro circular y no restringe el golpeo a la placa cóncava frontal, que abarca unos ±30 grados. El criterio de 8 cm presupone implícitamente ese golpeo frontal. Queda registrado como L8.

El barrido de parámetros se ejecuta de forma automatizada sobre la rejilla de configuraciones. Ese es el retorno concreto del gemelo digital: sintonizar un PID sobre hardware exige repetición física, desgaste de motores y descarga de batería; en simulación el mismo barrido se completa en minutos. El barrido fijó γ en 1.45 y mostró que ninguna combinación lleva el error lateral por debajo de 9 cm, primera evidencia de que el límite no era de sintonización.

---

## 7. Disposición de componentes

![Layout](figs/fig5_layout.jpg)

Tres decisiones deliberadas:

- **Batería atrás y baja.** Es el componente de mayor masa; desplaza el centro de gravedad hacia atrás y reduce la tendencia al vuelco en aceleración frontal.
- **IMU en mástil central.** Equidistante de ambos motores, minimiza la perturbación magnética.
- **Eje motriz por el centro geométrico.** El giro sobre el propio eje no desplaza el centro de rotación: el modelo cinemático ideal coincide con el comportamiento real.

El anillo IR se desplaza 22.5° respecto a los ejes cardinales para no competir en posición con los sensores ToF.

---

## 8. Limitaciones

| # | Limitación | Impacto | Mitigación |
|---|---|---|---|
| L1 | Restricción no holónoma: sin desplazamiento lateral | Alto | Aproximación curva; a futuro evaluar omnidireccional |
| L2 | Sin pateador, solo empuje | Alto | Placa cóncava; consecuencia directa de R1 |
| L3 | Perturbación magnética de los motores | Medio | Mástil, calibración hard/soft iron, más peso al giroscopio |
| L4 | ODE aproxima fricción con cono de Coulomb | Medio | Reajuste de ganancias sobre hardware |
| L5 | El modelo recibe velocidad directa, sin dinámica de motor | Medio | Añadir constante de tiempo de primer orden al PROTO |
| L6 | Sin cámara: no hay identificación visual de portería | Bajo | Se infiere del rumbo absoluto |
| L7 | Autonomía de 70 min | Bajo | Suficiente para dos partidos |
| L8 | El modelo de contacto permite empujar desde cualquier punto del perímetro, no solo desde la placa frontal | Medio | Causa directa del incumplimiento del criterio de error lateral. Se corrige restringiendo el impulso al arco frontal de ±30° |

**L4 y L5 constituyen la brecha sim-to-real.** Conviene enunciarla sin ambigüedad: *un modelo útil no es un modelo fiel, es un modelo cuyas simplificaciones son conocidas y acotadas.* El gemelo digital sirve para desarrollar y comparar estrategias, no para predecir con exactitud el comportamiento físico.

---

## 9. Estructura del repositorio

```
soccerbot-rd/
├── README.md                 ← este documento
├── simulador/
│   └── index.html            simulador del sistema de control
├── informe/
│   └── Reporte5_...html      informe completo del proyecto
└── figs/                     los cinco diagramas del diseño
```

**Ejecutar el simulador:** descargar `simulador/index.html` y abrirlo con doble clic. No requiere servidor, dependencias ni conexión.

**Leer el informe:** abrir `informe/Reporte5_SoccerBot-RD_Proyecto_Completo.html` en el navegador. Para obtenerlo en PDF, `Ctrl + P` y guardar como PDF.

Los parámetros de control del simulador (`KP`, `KI`, `KD`, `GAMMA`, `D0`, `D_NEAR`, `ALIGN_TOL`) están declarados como variables y pueden modificarse desde la consola del navegador para repetir el barrido sin editar el archivo.

---

## 10. Referencias

- Cyberbotics Ltd. (2026). *Webots: Open-source robot simulator*. https://cyberbotics.com
- GIRA. (2023). *rcj-soccer-sim*. GitHub. https://github.com/GIRA/rcj-soccer-sim
- Liu, C. L., & Layland, J. W. (1973). Scheduling algorithms for multiprogramming in a hard-real-time environment. *Journal of the ACM, 20*(1), 46–61. https://doi.org/10.1145/321738.321743
- Martins, F. N., Matejov, A., & Šuppa, M. (2022). Moving robotics competitions virtual: The case study of RoboCupJunior Soccer Simulation (SoccerSim). *Frontiers in Robotics and AI, 9*, 915322. https://doi.org/10.3389/frobt.2022.915322
- Michel, O. (2004). Cyberbotics Ltd. Webots: Professional mobile robot simulation. *International Journal of Advanced Robotic Systems, 1*(1), 39–42. https://doi.org/10.5772/5618
- RoboCupJunior Soccer Technical Committee. (2022). *RoboCupJunior Soccer Rules*. https://junior.robocup.org/
- Roboliga Virtual. (2026). *Campeonato latinoamericano de Sumo, Fútbol Robótico y Rescate*. https://virtual.roboliga.ar/
- Vishay Semiconductors. (2021). *TSSP58038* [Hoja de datos]. https://www.vishay.com/

---

*Documento de diseño · 4 de agosto de 2026 · Alcance: diseño conceptual y simulación, sin construcción física.*
