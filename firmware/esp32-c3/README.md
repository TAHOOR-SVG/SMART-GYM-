# SmartGym ESP32-C3 Firmware & Wokwi Simulation Guide

## 1. Architecture Overview

This PlatformIO project targets the **ESP32-C3** (`esp32-c3-devkitm-1`) machine controller for SmartGym automated selector-pin weight stacks.

### Modules (`include/` & `src/`)
1. `WiFiManager`: Station connection and automatic non-blocking reconnect.
2. `DeviceAuthentication`: Stores per-device `deviceId` and `deviceSecret` in ESP32 NVS (`Preferences`) and computes **HMAC-SHA256** signatures (`X-Device-Id`, `X-Device-Timestamp`, `X-Device-Nonce`, `X-Device-Signature`). Never embeds Firebase Admin keys or reusable secrets.
3. `FirebaseCommunication`: Communicates over HTTPS (`WiFiClientSecure`) / HTTP with the SmartGym Express gateway (`/api/devices/esp32/*`), syncing UTC time via SNTP or HTTP `Date` fallback.
4. `CommandProcessor`: Consumes pending pin commands, prevents duplicate `requestId` execution, runs pre-actuation safety evaluation, and emits `ACCEPTED -> EXECUTING -> COMPLETED | REJECTED | FAILED` acknowledgements.
5. `MotorController`: Evaluates N20 geared DC motor control with strict `ACTUATOR_PINS_VERIFIED` and `MOTOR_DRIVER_VERIFIED` compile/runtime guards. Refuses to energize motors when unassigned/unverified.
6. `PositionController`: Abstraction for **Encoder**, **Hall-Effect**, or **4-channel Limit Switch** pin position feedback (`POSITION_SENSOR_VERIFIED` guard).
7. `SensorManager`: Interfaces with **MPU6050** and **VL53L0X ToF** (or explicitly simulated virtual sensors when compiled with `WOKWI_SIMULATION=1`).
8. `SafetyController`: Enforces all 8 physical & logical interlocks before actuator energization.
9. `EmergencyStop`: Interrupt-driven Normally-Closed (NC) switch monitor plus software latch (and virtual Wokwi toggle switch when `WOKWI_SIMULATION=1`).
10. `DeviceTelemetry`: Serializes MPU6050, ToF, position sensor, and motor current diagnostics.
11. `ErrorLogger`: Ring-buffered fault queue uploaded asynchronously to the SmartGym server.

---

## 2. Safety-Critical Hardware Requirements (MANDATORY)

1. **Physical E-Stop Wiring (Hardware Interlock)**:
   - Wire a latching **Normally-Closed (NC)** mushroom Emergency Stop switch **directly in series with the motor driver power rail (`VMOT`)** so pressing E-Stop cuts power to the N20 motor physically even if the ESP32-C3 hangs.
   - Optionally tee a pull-up sense line to `PIN_ESTOP_SENSE` so firmware immediately latches `SAFETY_LOCKED` and reports the E-Stop event to the user UI.
2. **Unverified Pinout Guard (`hardware_config.h`)**:
   - Motor driver model, gear ratio, supply voltage, stall current, GPIO assignments, and rack-and-pinion vs. cable-pull geometry are **under evaluation** and intentionally set to `UNASSIGNED_GPIO (-1)` with `ACTUATOR_PINS_VERIFIED=0`.
   - Do **NOT** flip `ACTUATOR_PINS_VERIFIED`, `MOTOR_DRIVER_VERIFIED`, or `POSITION_SENSOR_VERIFIED` to `1` until bench tests confirm hardware specs.
   - `WOKWI_SIMULATION=1` includes a compile-time `#error` guard preventing any verified flag from ever being enabled in simulation builds.
3. **Zero Actuation Under Load**:
   - Pin movement is **strictly blocked** unless the ToF sensor confirms the weight stack is resting on the base (`stackAtRest == true`, `loadDetected == false`) AND MPU6050 confirms stillness (`motionDetected == false`).
4. **No Auto-Restart After Disconnect or Power Loss**:
   - On WiFi loss, heartbeat expiry (>12s), or reboot, `MotorController::stopImmediately()` cuts motor PWM/enable pins and clears queued commands.

---

## 3. Physical ESP32-C3 Build, Flashing & Provisioning (PlatformIO)

1. **Preconfigured Hosted Backend**:
   - Production builds (`[env:esp32-c3-devkitm-1]`) default to `https://smartgymofficial.netlify.app` with DigiCert Root CA TLS verification enabled (`include/root_ca_certs.h`).
   - All motor/actuator outputs remain safety-locked (`ACTUATOR_PINS_VERIFIED=0`, `MOTOR_DRIVER_VERIFIED=0`, `POSITION_SENSOR_VERIFIED=0`, all motor GPIOs `UNASSIGNED_GPIO = -1`).

2. **Build & Flash over USB** (`esp32-c3-devkitm-1` uses onboard CP2102N USB-to-UART at `115200` baud; if flashing fails to enter bootloader on your board, hold **BOOT**, tap **RST**, then release **BOOT**):
   ```bash
   cd firmware/esp32-c3
   # Optional: bake Wi-Fi credentials at build time (or configure over Serial below)
   # export SMARTGYM_WIFI_SSID="Your_2.4GHz_WiFi_SSID"
   # export SMARTGYM_WIFI_PASSWORD="Your_WiFi_Password"
   pio run -e esp32-c3-devkitm-1 -t upload
   pio device monitor -b 115200
   ```
   *(Note: ESP32-C3 supports 2.4 GHz Wi-Fi only; 5 GHz-only SSIDs will not connect.)*

3. **Pair & Provision in Serial Monitor (`115200` baud)**:
   - Open SmartGym (`https://smartgymofficial.netlify.app/machine-control`) → click **Pair ESP32-C3**, generate a challenge code, enter e.g. `esp32c3-lat-01`, and copy the **Serial PAIR Command**.
   - In PlatformIO Serial Monitor, run:
     ```text
     WIFI Your_2.4GHz_SSID|Your_WiFi_Password
     PAIR esp32c3-lat-01 sgdev_your_one_time_secret_here
     STATUS
     ```
   - Both Wi-Fi credentials and device HMAC credentials are saved in ESP32 NVS (`Preferences`) and survive power cycles. Wait ~4 seconds and verify the web app switches from **OFFLINE** to **ONLINE · TELEMETRY ONLY**.

---

## 4. Wokwi ESP32-C3 Simulation Setup (`esp32-c3-wokwi-sim`)

The isolated `[env:esp32-c3-wokwi-sim]` environment targets **`board-esp32-c3-devkitm-1`** with:
- `WOKWI_SIMULATION=1`
- `ACTUATOR_PINS_VERIFIED=0`, `MOTOR_DRIVER_VERIFIED=0`, `POSITION_SENSOR_VERIFIED=0`
- Wi-Fi SSID: `Wokwi-GUEST` (open network)
- Virtual non-actuator peripherals in `diagram.json`:
  - `wokwi-mpu6050` on I2C (`GPIO4` SDA, `GPIO5` SCL) — simulated IMU
  - `wokwi-potentiometer` on `GPIO0` (ADC1) — simulated ToF stack displacement (`120mm` rest -> `620mm` lifted)
  - `wokwi-pushbutton` on `GPIO6` — virtual E-Stop toggle
  - Red LED (`GPIO7`) = Safety Lock / E-Stop engaged; Green LED (`GPIO3`) = Wi-Fi + Provisioned + Link OK

### Launching Wokwi Simulation

1. Build the simulation ELF/BIN image:
   ```bash
   cd firmware/esp32-c3
   # Optional: point to a hosted HTTPS SmartGym backend URL (defaults to http://host.wokwi.internal:3000)
   export SMARTGYM_SERVER_URL="https://your-smartgym-backend.example.com"
   pio run -e esp32-c3-wokwi-sim
   ```
   - Strict TLS certificate validation is enabled for all `https://` requests via `include/root_ca_certs.h` (or `-DSMARTGYM_ROOT_CA_PEM`); `setInsecure()` is never used.
2. Start Wokwi:
   - **VS Code Wokwi Extension**: Open `firmware/esp32-c3/diagram.json` and click **Start Simulation**.
   - **Wokwi CLI** (requires a personal `WOKWI_CLI_TOKEN` from `wokwi.com/dashboard/ci`):
     ```bash
     cd firmware/esp32-c3
     export WOKWI_CLI_TOKEN="your_wokwi_token"
     wokwi-cli --timeout 30000 .
     ```
3. Pair & provision your virtual ESP32-C3 (no hardcoded production secrets):
   - Open SmartGym → **Machine Control** → **Pair ESP32-C3** → generate a pairing code for e.g. `esp32c3-wokwi-01` → copy the one-time `deviceSecret`.
   - In the Wokwi Serial Monitor (`115200` baud), run:
     ```text
     PAIR esp32c3-wokwi-01 sgdev_your_one_time_secret_here
     ```
   - Useful simulation Serial commands: `STATUS`, `ESTOP`, `RELEASE_ESTOP`, `SIM STACK LIFT`, `SIM STACK REST`, `SIM MOTION ON`, `SIM REP`, `SIM FAULT ON`, `TEST_REPLAY`, `URL https://...`.

### Running the Backend Protocol E2E Verification Script

When testing locally against the SmartGym Express server (`http://localhost:3000`) without physical hardware:

```bash
node firmware/esp32-c3/test/verify_protocol_e2e.mjs
```
