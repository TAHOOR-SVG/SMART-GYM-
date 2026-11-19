# SmartGym ESP32-C3 Firmware & Hardware Integration Guide

## 1. Architecture Overview

This PlatformIO project targets the **ESP32-C3** (`esp32-c3-devkitm-1`) machine controller for SmartGym automated selector-pin weight stacks.

### Modules (`include/` & `src/`)
1. `WiFiManager`: Station connection and automatic non-blocking reconnect.
2. `DeviceAuthentication`: Stores per-device `deviceId` and `deviceSecret` in ESP32 NVS (`Preferences`) and computes **HMAC-SHA256** signatures (`X-Device-Id`, `X-Device-Timestamp`, `X-Device-Signature`). Never embeds Firebase Admin keys or reusable secrets.
3. `FirebaseCommunication`: Communicates over HTTPS/HTTP with the SmartGym Express gateway (`/api/devices/esp32/*`), which forwards verified user state to Firestore.
4. `CommandProcessor`: Consumes pending pin commands, prevents duplicate `requestId` execution, runs pre-actuation safety evaluation, and emits `ACCEPTED -> EXECUTING -> COMPLETED | REJECTED | FAILED` acknowledgements.
5. `MotorController`: Evaluates N20 geared DC motor control with strict `ACTUATOR_PINS_VERIFIED` and `MOTOR_DRIVER_VERIFIED` compile/runtime guards. Refuses to energize motors when unassigned/unverified.
6. `PositionController`: Abstraction for **Encoder**, **Hall-Effect**, or **4-channel Limit Switch** pin position feedback (`POSITION_SENSOR_VERIFIED` guard).
7. `SensorManager`: Interfaces with **MPU6050** (6-axis IMU for motion & rep phase) and **VL53L0X ToF** (weight stack displacement / suspension check).
8. `SafetyController`: Enforces all 8 physical & logical interlocks before actuator energization.
9. `EmergencyStop`: Interrupt-driven Normally-Closed (NC) switch monitor plus software latch.
10. `DeviceTelemetry`: Serializes MPU6050, ToF, position sensor, and motor current diagnostics.
11. `ErrorLogger`: Ring-buffered fault queue uploaded asynchronously to the SmartGym server.

---

## 2. Safety-Critical Hardware Requirements (MANDATORY)

1. **Physical E-Stop Wiring (Hardware Interlock)**:
   - Wire a latching **Normally-Closed (NC)** mushroom Emergency Stop switch **directly in series with the motor driver power rail (`VMOT`)** so pressing E-Stop cuts power to the N20 motor physically even if the ESP32-C3 hangs.
   - Optionally tee a pull-up sense line to `PIN_ESTOP_SENSE` so firmware immediately latches `SAFETY_LOCKED` and reports the E-Stop event to the user UI.
2. **Unverified Pinout Guard (`hardware_config.h`)**:
   - Motor driver model, gear ratio, supply voltage, stall current, GPIO assignments, and rack-and-pinion vs. cable-pull geometry are **under evaluation** and intentionally set to `UNASSIGNED_GPIO (-1)` with `ACTUATOR_PINS_VERIFIED=0`.
   - Do **NOT** flip `ACTUATOR_PINS_VERIFIED`, `MOTOR_DRIVER_VERIFIED`, or `POSITION_SENSOR_VERIFIED` to `1` until bench tests confirm:
     - Actual motor driver IC (e.g., DRV8833 / TB6612FNG / TMC) & flyback protection
     - Measured N20 stall current vs. `MOTOR_OVERCURRENT_MA`
     - Verified I2C SDA/SCL pins & pull-ups for MPU6050 + VL53L0X
     - Verified limit switches / encoder calibration across Pins 1–4
3. **Zero Actuation Under Load**:
   - Pin movement is **strictly blocked** unless the ToF sensor confirms the weight stack is resting on the base (`stackAtRest == true`, `loadDetected == false`) AND MPU6050 confirms stillness (`motionDetected == false`).
4. **No Auto-Restart After Disconnect or Power Loss**:
   - On WiFi loss, heartbeat expiry (>12s), or reboot, `MotorController::stopImmediately()` cuts motor PWM/enable pins and clears queued commands.

---

## 3. Building & Flashing (PlatformIO)

```bash
cd firmware/esp32-c3
pio run
pio run -t upload
pio device monitor -b 115200
```

Before flashing field units, supply Wi-Fi credentials and NVS `deviceId`/`deviceSecret` obtained from the **Machine Control → Pair ESP32-C3** flow in the SmartGym web app via build flags or serial provisioning (never commit credentials to Git).
