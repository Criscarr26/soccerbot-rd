# SoccerBot RD

**Design of a low-cost RoboCupJunior soccer robot, with its control system validated in simulation**

*Intelligent Robotics* course project, ITLA (2026). Author: Cristian Carrera. Scope: design and
simulation, with no physical construction. The simulator interface is in English (translated on 2026-12-21;
its code keeps the Spanish state and role names of the design report and shows them in English on screen). The
full report is the original course deliverable and is in Spanish.

### Try it: [criscarr26.github.io/soccerbot-rd/simulador](https://criscarr26.github.io/soccerbot-rd/simulador/)

The simulator runs in the browser, with nothing to install. Every figure under *Validation* comes from it
and can be reproduced.

| Resource | What it is |
|---|---|
| [`simulador/index.html`](simulador/index.html) | Control-system simulator: runs the algorithms described below against a baseline rival team, with an automatic referee |
| [`informe/`](informe/Reporte5_SoccerBot-RD_Proyecto_Completo.html) | Full project report (open in a browser; print to PDF) |
| [`figs/`](figs) | The five design diagrams |
| [`tests/`](tests) | Smoke test of the simulator |

In the simulator you can switch between the curved and the direct approach, show the IR ring, follow the attacker,
run up to 4x faster and restart the match; the metrics accumulate live. It also implements the choice of role by
distance to the ball and the referee's lack-of-progress rule. To use it offline, download `simulador/index.html`
and open it with a double click: it needs no server, dependencies or connection.

## Problem

The main barrier in educational robotics is cost. A competitive RoboCupJunior Soccer robot (omnidirectional
drive, solenoid kicker, IR ring, digital compass) costs between US$400 and US$800, and a team needs at
least two. This design looks for **the most capable robot that fits a hard budget**, with a simulator that
lets a team develop strategy without the hardware.

**Cost reached: US$81 in materials**, against a limit of US$120.

## Requirements

| ID | Requirement | Verification |
|----|-----------|--------------|
| R1 | Materials under US$120 | Priced list: US$81 |
| R2 | RCJ envelope: 220 mm in diameter and height | Layout drawing |
| R3 | Mass under 1.1 kg (Lightweight) | Sum of component masses |
| R4 | Ball angular resolution of 45° or better | Ring of 8 receivers + centroid |
| R5 | 100 Hz control loop without missed deadlines | FreeRTOS schedulability analysis |
| R6 | Wireless coordination with a second robot | ESP-NOW link |
| R7 | **Kinematic parity with the simulated model** | Same actuation interface in both |

R7 conditions everything else: if the physical and simulated robots do not share a kinematic structure, a
strategy developed in simulation does not transfer.

## Architecture

![Layered architecture](figs/fig1_bloques.jpg)

Power is physically separated from the rest, so H-bridge switching transients do not reach the ADC rail or
the I2C bus.

![Interconnection](figs/fig2_interconexion.jpg)

The four layers are separated by power rail, not only in the drawing: when an H-bridge reverses a motor, it
produces peaks of several amperes.

### Main decisions

| Criterion | ESP32-S3 | Arduino Nano | RP2040 |
|---|---|---|---|
| Cores / frequency | 2 × 240 MHz | 1 × 16 MHz | 2 × 133 MHz |
| SRAM | 512 KB | 2 KB | 264 KB |
| Native wireless | WiFi + BLE + ESP-NOW | No | WiFi without ESP-NOW |
| Encoder counting | PCNT in hardware | Interrupts | PIO |
| Cost | US$8 | US$4 | US$7 |

The ATmega328P of the Nano is ruled out for a measurable reason: sampling 8 receivers at 200 Hz, reading three
I2C devices, counting two quadrature encoders and closing a PID at 100 Hz does not fit in 16 MHz without missing
deadlines.

An omnidirectional drive would allow lateral movement, a real advantage when chasing a ball. It is discarded
because it needs four motors and special wheels (about US$60 more, half of the whole budget) and because it breaks
R7: the robots of the simulator are differential. The curved approach is the algorithmic compensation.

| Component | Chosen | Discarded | Reason |
|---|---|---|---|
| Controller | ESP32-S3 (US$8) | Arduino Nano, RP2040 | Two 240 MHz cores, native ESP-NOW and hardware encoder counting |
| Drive | Differential | Omnidirectional | About US$60 less, and it keeps parity with the simulator |
| Ball sensing | 8 × TSSP58038 | 16 receivers | Half the cost and scan time; the centroid interpolates |
| Heading | MPU-6050 + QMC5883L | BNO055 | US$5 vs. US$25; fusion is done in software |
| Distance | 4 × VL53L0X | HC-SR04 | No multiple echoes or interference between robots |
| Power | TB6612FNG | L298N | 0.5 V drop instead of 2 V |
| Kicker | Concave plate | Solenoid | Budget, and parity with the simulator |

<details>
<summary>Bill of materials (US$81.00)</summary>

| Component | Qty | Unit | Subtotal |
|---|---|---|---|
| ESP32-S3-WROOM-1 DevKit | 1 | 8.00 | 8.00 |
| TSSP58038 IR receiver | 8 | 1.50 | 12.00 |
| MPU-6050 | 1 | 3.00 | 3.00 |
| QMC5883L | 1 | 2.00 | 2.00 |
| VL53L0X | 4 | 3.00 | 12.00 |
| N20 motor 6 V 300 rpm with encoder | 2 | 7.00 | 14.00 |
| TB6612FNG driver | 1 | 3.00 | 3.00 |
| 2S 1000 mAh LiPo battery | 1 | 10.00 | 10.00 |
| MP1584 converter | 1 | 2.00 | 2.00 |
| 42 mm wheels + 2 casters | 1 | 4.00 | 4.00 |
| PLA chassis + screws | 1 | 6.00 | 6.00 |
| Perfboard, wiring, fuse | 1 | 5.00 | 5.00 |

</details>

The total leaves a 32 % margin below the limit on purpose: it absorbs import costs and the replacement of damaged
parts, which in school robotics are a recurring expense.

## Control

![FreeRTOS tasks](figs/fig4_tareas.jpg)

Seven tasks with fixed period and priority. Acquisition is pinned to core 0 and control to core 1, so a
blocking I2C read does not delay the loop. Tasks share the latest value through `xQueueOverwrite`; a FIFO
queue would feed stale readings to a 10 ms loop. Estimated utilization is 41 % on core 0 and 28 % on core
1, below the 0.72 Liu–Layland bound assumed for the analysis.

**Ball angle.** Intensity-weighted angular centroid, which interpolates between receivers instead of
jumping in 45° steps (effective resolution close to 10°):

$$\hat{\theta}_{ball} = \mathrm{atan2}\left(\sum_{i=0}^{7} s_i \sin\phi_i,\ \sum_{i=0}^{7} s_i \cos\phi_i\right)$$

![IR ring](figs/fig3_anillo_ir.jpg)

**Heading fusion.** Complementary filter with $\alpha = 0.98$ and a 10 ms period: the gyroscope governs
fast dynamics and the magnetometer slowly corrects drift.

$$\theta_k = \alpha\left(\theta_{k-1} + \omega_z\,\Delta t\right) + (1-\alpha)\,\theta_{mag}$$

With these values the time constant is about 0.5 s. It is preferred to a Kalman filter because it is cheaper to
compute and does not need a statistical model of the noise, which in practice is unknown.

**Heading control.** PID with the error wrapped to $[-\pi, \pi]$ and conditional anti-windup: when the
actuator saturates, integration freezes.

$$u_k = K_p e_k + K_i \sum_{j=0}^{k} e_j \Delta t + K_d \frac{e_k - e_{k-1}}{\Delta t}, \qquad \omega_R = \frac{v^{*} + u}{r}, \quad \omega_L = \frac{v^{*} - u}{r}$$

Without the wrapping, a real error of 10° that crosses the origin would be read as 350° and the robot would turn
the wrong way. Without anti-windup, a robot blocked against a wall would accumulate a huge integral and turn
violently when released.

**Curved approach.** Driving straight at the ball is intuitive and wrong: arriving from the wrong side
pushes it toward your own goal. Far from the ball the robot describes a wide arc; as it gets closer, the
path converges already aligned with the rival goal.

$$\theta^{*} = \theta_{ball} + \gamma\,\mathrm{sgn}(\theta_{ball})\,e^{-d/d_0}$$

**State machine:**

```
SEARCH → APPROACH → ALIGN → PUSH
   ↑                          │
   └──── RECOVER ← DEFEND ←───┘
```

**Motion task.** Design of the 100 Hz loop for the ESP32 (it has not been run on hardware):

```c
void task_motion(void *arg) {
    TickType_t last = xTaskGetTickCount();
    const TickType_t PERIOD = pdMS_TO_TICKS(10);   /* 100 Hz */
    pid_t pid = pid_init(KP, KI, KD, U_MIN, U_MAX);
    robot_state_t st;
    setpoint_t sp;

    for (;;) {
        xQueuePeek(q_state,    &st, 0);     /* mailbox: latest value */
        xQueuePeek(q_setpoint, &sp, 0);

        if (st.fault != FAULT_NONE) {       /* safety stop */
            motors_brake();
            pid_reset(&pid);
            vTaskDelayUntil(&last, PERIOD);
            continue;
        }

        float e = wrap_pi(sp.heading - st.heading);
        float u = pid_update(&pid, e, DT); /* anti-windup inside */

        float w_r = (sp.speed + u) / WHEEL_RADIUS;
        float w_l = (sp.speed - u) / WHEEL_RADIUS;

        motors_set_velocity(w_l, w_r);
        vTaskDelayUntil(&last, PERIOD);    /* period without drift */
    }
}
```

`vTaskDelayUntil` fixes the period from the previous wake-up and does not accumulate drift; `vTaskDelay` would add
the computing time of each cycle to the period.

## Validation

> These figures come from the simulator in [`simulador/`](simulador/index.html), which runs the same
> control stack, the same noisy IR-ring model and the same differential kinematics with a fixed 10 ms
> step. **They do not come from Webots or from hardware.** Porting the tuned controller to the Webots
> PROTO is future work.

20 matches of 20 minutes per configuration with fixed seeds: 415 kick-offs from random positions, 10,209
ball contacts and 2,399,597 control cycles.

| Metric | Criterion | SoccerBot RD | Baseline | Without curve | Met |
|---|---|---|---|---|---|
| Capture time | Below baseline | **2.92 s ± 0.84** | 3.81 s | 4.09 s | Yes |
| RMS lateral error at contact | < 8 cm | 9.96 cm | 10.68 cm | 10.92 cm | **No** |
| Own-goal rate | < 5 % | **2.40 %** | 8.47 % | 13.16 % | Yes |
| Goals per match | Positive difference | **17.10** | 3.05 | 3.70 | Yes |
| Missed loop deadlines | Zero | **0** | | | Yes |

*Without curve* is a controlled ablation: same robot, curved approach disabled. It cuts the own-goal rate
from 13.16 % to 2.40 %.

**Four of the five criteria are met. Lateral error is not**, and the threshold was not adjusted to make it
fit. The cause is the contact model, which lets the robot push the ball from any point of its perimeter
instead of only the front plate (limitation L8). A parameter sweep fixed γ at 1.45 and showed that no
combination brings the error below 9 cm.

The sweep runs automatically over a grid of configurations. That is the concrete return of the digital
twin: tuning a PID on hardware means physical repetition, motor wear and battery discharge, while the same
sweep takes minutes in simulation. The control parameters (`KP`, `KI`, `KD`, `GAMMA`, `D0`, `D_NEAR`,
`ALIGN_TOL`) are variables that can be changed from the browser console to repeat it without editing the file.

## Tests

The simulator smoke test uses only Node.js built-ins and executes 5,000 fixed simulation steps with a lightweight DOM stub:

```bash
node tests/simulator-smoke.js
```

It checks finite robot state, telemetry updates, the approach-mode control, and reset behavior. The browser visualization itself is still best reviewed through the live simulator link above.

## Modeling for Webots

Webots (Apache 2.0, ODE physics engine) is the target environment: it simulates collisions and friction, runs
Python controllers, and is the base of SoccerSim and RoboLiga Virtual, so the model can be placed in a
competition world that is already validated. The design maps every component to a node:

| Webots node | Qty | Corresponds to |
|---|---|---|
| `Solid` + `Physics` | 1 | Chassis, 0.85 kg |
| `HingeJoint` + `RotationalMotor` | 2 | N20 motors |
| `PositionSensor` | 2 | Encoders |
| `DistanceSensor` (infra-red) | 8 | TSSP58038 ring, 5 % noise |
| `DistanceSensor` (laser) | 4 | VL53L0X, 0.03–2.0 m |
| `Compass` + `InertialUnit` | 1 each | QMC5883L + MPU-6050 |
| `Emitter` / `Receiver` | 1 each | ESP-NOW link |
| `GPS` | 1 | **Debugging only: disabled in competition** |

Webots can give the exact position of the robot, which the real hardware does not know. A strategy that used it
would work in simulation and fail on the physical robot, so the simulated robot must accept the same limits of
observation as the hardware.

## Component layout

![Layout](figs/fig5_layout.jpg)

- **Battery at the back and low.** It is the heaviest component; it moves the center of gravity back and makes
  the robot less likely to tip over when it accelerates.
- **IMU on a central mast.** At the same distance from both motors, it reduces the magnetic disturbance.
- **Drive axle through the geometric center.** Turning in place does not move the center of rotation, so the ideal
  kinematic model matches the real behavior.

The IR ring is rotated 22.5° from the cardinal axes so that it does not compete for space with the ToF sensors.

## Known limitations

| # | Limitation | Mitigation |
|---|---|---|
| L1 | No lateral movement (non-holonomic) | Curved approach |
| L2 | No kicker, only pushing | Concave plate; follows from the budget |
| L3 | Magnetic disturbance from the motors | Mast, hard/soft-iron calibration |
| L4 | Simplified friction model | Retune gains on hardware |
| L5 | No motor dynamics in the model | Add a first-order time constant |
| L6 | No camera | Goal position inferred from heading |
| L7 | Estimated 70 min of battery life | Enough for two matches |
| L8 | Contact allowed on the whole perimeter | Restrict the impulse to the ±30° front arc |

L4 and L5 are the sim-to-real gap. The simulator is useful to develop and compare strategies, not to
predict physical behavior exactly.

## References

- Cyberbotics Ltd. (2026). *Webots: Open-source robot simulator*. https://cyberbotics.com
- GIRA. (2023). *rcj-soccer-sim*. https://github.com/GIRA/rcj-soccer-sim
- Liu, C. L., & Layland, J. W. (1973). Scheduling algorithms for multiprogramming in a hard-real-time environment. *Journal of the ACM, 20*(1), 46–61. https://doi.org/10.1145/321738.321743
- Martins, F. N., Matejov, A., & Šuppa, M. (2022). Moving robotics competitions virtual. *Frontiers in Robotics and AI, 9*, 915322. https://doi.org/10.3389/frobt.2022.915322
- Michel, O. (2004). Webots: Professional mobile robot simulation. *International Journal of Advanced Robotic Systems, 1*(1), 39–42. https://doi.org/10.5772/5618
- RoboCupJunior Soccer Technical Committee. (2022). *RoboCupJunior Soccer Rules*. https://junior.robocup.org/
- Vishay Semiconductors. (2021). *TSSP58038* [Data sheet]. https://www.vishay.com/
- RoboLiga Virtual. (2026). *Latin American championship of Sumo, Robot Soccer and Rescue*. https://virtual.roboliga.ar/

## License

MIT. See [LICENSE](LICENSE).
