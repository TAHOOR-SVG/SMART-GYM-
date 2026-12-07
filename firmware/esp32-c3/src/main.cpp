#include <Arduino.h>
#include <Preferences.h>
#include <time.h>

#include "hardware_config.h"
#if WOKWI_SIMULATION == 1
#include "wokwi_sim_config.h"
#endif
#include "WiFiManager.h"
#include "DeviceAuthentication.h"
#include "FirebaseCommunication.h"
#include "CommandProcessor.h"
#include "MotorController.h"
#include "PositionController.h"
#include "SensorManager.h"
#include "SafetyController.h"
#include "EmergencyStop.h"
#include "DeviceTelemetry.h"
#include "ErrorLogger.h"

namespace {
#if WOKWI_SIMULATION == 1
constexpr char FIRMWARE_VERSION[] = "0.4.0-esp32c3-wokwi-sim";
#else
constexpr char FIRMWARE_VERSION[] = "0.4.0-esp32c3";
#endif

// Configure via build flags or NVS/Serial provisioning; never commit credentials here.
#ifndef SMARTGYM_WIFI_SSID
#define SMARTGYM_WIFI_SSID ""
#endif
#ifndef SMARTGYM_WIFI_PASSWORD
#define SMARTGYM_WIFI_PASSWORD ""
#endif
#ifndef SMARTGYM_SERVER_URL
#define SMARTGYM_SERVER_URL ""
#endif

WiFiManagerModule gWifi;
DeviceAuthenticationModule gAuth;
FirebaseCommunicationModule gComms;
CommandProcessorModule gCommands;
MotorControllerModule gMotor;
PositionControllerModule gPosition;
SensorManagerModule gSensors;
SafetyControllerModule gSafety;
EmergencyStopModule gEstop;
DeviceTelemetryModule gTelemetry;
ErrorLoggerModule gLogger;

uint32_t gLastHeartbeatMs = 0;
uint32_t gLastTelemetryMs = 0;
uint32_t gLastPollMs = 0;
uint32_t gLastClockSyncAttemptMs = 0;
bool gLastHeartbeatOk = false;
String gSerialLineBuffer;

String resolveInitialServerUrl() {
  Preferences prefs;
  String savedUrl = "";
  if (prefs.begin("smartgym_cfg", true)) {
    savedUrl = prefs.getString("serverUrl", "");
    prefs.end();
  }
  if (!savedUrl.isEmpty()) return savedUrl;

  String buildUrl = String(SMARTGYM_SERVER_URL);
  buildUrl.trim();
  if (!buildUrl.isEmpty()) return buildUrl;

#if WOKWI_SIMULATION == 1
  return String(SMARTGYM_DEFAULT_SIM_SERVER_URL);
#else
  return "";
#endif
}

void saveServerUrlPreference(const String& url) {
  Preferences prefs;
  if (prefs.begin("smartgym_cfg", false)) {
    prefs.putString("serverUrl", url);
    prefs.end();
  }
}

void printSerialHelp() {
  Serial.println("\n=== SmartGym ESP32-C3 Serial Console ===");
  Serial.println("  HELP                         - Show available commands");
  Serial.println("  STATUS                       - Print device, Wi-Fi, safety & sensor status");
  Serial.println("  PAIR <deviceId> <secret>     - Save NVS credentials from Machine Control");
  Serial.println("  UNPAIR                       - Clear stored NVS credentials");
  Serial.println("  URL <https://server-url>     - Set SmartGym backend URL");
#if WOKWI_SIMULATION == 1
  Serial.println("  --- Wokwi Simulation Controls (Actuators remain UNVERIFIED=0) ---");
  Serial.println("  ESTOP                        - Engage virtual E-Stop");
  Serial.println("  RELEASE_ESTOP                - Release local virtual E-Stop (unless server locked)");
  Serial.println("  SIM STACK REST|LIFT|AUTO     - Simulate ToF stack rest/lifted or pot control");
  Serial.println("  SIM MOTION ON|OFF|AUTO       - Simulate MPU6050 motion or I2C sensor");
  Serial.println("  SIM REP                      - Increment simulated rep count");
  Serial.println("  SIM FAULT ON|OFF             - Simulate sensor fault state");
  Serial.println("  TEST_REPLAY                  - Verify backend 401 replay protection");
#endif
  Serial.println("========================================\n");
}

void printStatus() {
  const MpuReading mpu = gSensors.getMpuReading();
  const TofReading tof = gSensors.getTofReading();
  Serial.println("\n--- SmartGym Controller Status ---");
#if WOKWI_SIMULATION == 1
  Serial.println("Mode: WOKWI_SIMULATION (SIMULATED SENSORS; ACTUATORS LOCKED)");
#else
  Serial.println("Mode: PRODUCTION FIRMWARE");
#endif
  Serial.printf("Firmware: %s\n", FIRMWARE_VERSION);
  Serial.printf("Safety Gates: ACTUATOR_PINS_VERIFIED=%d, MOTOR_DRIVER_VERIFIED=%d, POSITION_SENSOR_VERIFIED=%d\n",
    ACTUATOR_PINS_VERIFIED, MOTOR_DRIVER_VERIFIED, POSITION_SENSOR_VERIFIED);
  Serial.printf("Wi-Fi Connected: %s (RSSI: %d dBm)\n",
    gWifi.isConnected() ? "YES" : "NO", gWifi.getRssiDbm());
  Serial.printf("Clock Synced: %s\n", gComms.isClockSynced() ? "YES" : "NO");
  Serial.printf("Server URL: %s\n", gComms.getServerBaseUrl().c_str());
  Serial.printf("Provisioned: %s (deviceId=%s)\n",
    gAuth.isProvisioned() ? "YES" : "NO",
    gAuth.isProvisioned() ? gAuth.getDeviceId().c_str() : "none");
  Serial.printf("E-Stop Engaged: %s (%s)\n",
    gEstop.isEngaged() ? "YES" : "NO", gEstop.getReason().c_str());
  Serial.printf("MPU6050 [%s]: health=%s accel=%.2fg motion=%s phase=%s reps=%u\n",
    gSensors.isSimulated() ? "SIMULATED" : "HW",
    gSensors.healthToString(mpu.health),
    mpu.accelMagnitudeG,
    mpu.motionDetected ? "true" : "false",
    mpu.repPhase,
    mpu.repCount);
  Serial.printf("ToF [%s]: health=%s dist=%ldmm rest=%s load=%s\n",
    gSensors.isSimulated() ? "SIMULATED" : "HW",
    gSensors.healthToString(tof.health),
    static_cast<long>(tof.distanceMm),
    tof.stackAtRest ? "true" : "false",
    tof.loadDetected ? "true" : "false");
  Serial.printf("Motor Running: %s | Last Heartbeat OK: %s\n",
    gMotor.isRunning() ? "YES" : "NO", gLastHeartbeatOk ? "YES" : "NO");
  Serial.println("----------------------------------\n");
}

void handleSerialCommand(String line) {
  line.trim();
  if (line.isEmpty()) return;

  if (line.equalsIgnoreCase("HELP")) {
    printSerialHelp();
    return;
  }
  if (line.equalsIgnoreCase("STATUS")) {
    printStatus();
    return;
  }
  if (line.equalsIgnoreCase("UNPAIR")) {
    gAuth.clearCredentials();
    gLastHeartbeatOk = false;
    Serial.println("[AUTH] Cleared stored deviceId and deviceSecret from NVS.");
    return;
  }
  if (line.startsWith("PAIR ")) {
    const String rest = line.substring(5);
    const int spaceIdx = rest.indexOf(' ');
    if (spaceIdx <= 0) {
      Serial.println("[AUTH] Usage: PAIR <deviceId> <deviceSecret>");
      return;
    }
    String devId = rest.substring(0, spaceIdx);
    String secret = rest.substring(spaceIdx + 1);
    devId.trim();
    secret.trim();
    if (devId.length() < 4 || secret.length() < 8) {
      Serial.println("[AUTH] Invalid deviceId or deviceSecret length.");
      return;
    }
    if (gAuth.saveCredentials(devId, secret)) {
      Serial.printf("[AUTH] Saved NVS credentials for deviceId=%s. Heartbeats enabled.\n", devId.c_str());
    } else {
      Serial.println("[AUTH] Failed to write NVS credentials.");
    }
    return;
  }
  if (line.startsWith("URL ")) {
    String url = line.substring(4);
    url.trim();
    if (!url.startsWith("http://") && !url.startsWith("https://")) {
      Serial.println("[COMMS] URL must start with http:// or https://");
      return;
    }
    gComms.setServerBaseUrl(url);
    saveServerUrlPreference(gComms.getServerBaseUrl());
    Serial.printf("[COMMS] Updated backend URL to %s\n", gComms.getServerBaseUrl().c_str());
    return;
  }

#if WOKWI_SIMULATION == 1
  if (line.equalsIgnoreCase("ESTOP")) {
    gEstop.latchSoftwareStop("[SIMULATION] Virtual E-Stop latched via Serial console.");
    Serial.println("[WOKWI_SIMULATION][ESTOP] Virtual E-Stop ENGAGED.");
    return;
  }
  if (line.equalsIgnoreCase("RELEASE_ESTOP")) {
    if (gEstop.clearSimulationLatch()) {
      Serial.println("[WOKWI_SIMULATION][ESTOP] Virtual E-Stop RELEASED (actuators remain unverified).");
    } else {
      Serial.println("[WOKWI_SIMULATION][ESTOP] Cannot release: server software lock is active.");
    }
    return;
  }
  if (line.equalsIgnoreCase("SIM STACK REST")) {
    gSensors.setSimulatedStackOverride(0);
    Serial.println("[WOKWI_SIMULATION] Simulated stack forced to REST (120mm).");
    return;
  }
  if (line.equalsIgnoreCase("SIM STACK LIFT")) {
    gSensors.setSimulatedStackOverride(1);
    Serial.println("[WOKWI_SIMULATION] Simulated stack forced to LIFTED (340mm, loadDetected=true).");
    return;
  }
  if (line.equalsIgnoreCase("SIM STACK AUTO")) {
    gSensors.setSimulatedStackOverride(-1);
    Serial.println("[WOKWI_SIMULATION] Simulated stack returned to Wokwi potentiometer control.");
    return;
  }
  if (line.equalsIgnoreCase("SIM MOTION ON")) {
    gSensors.setSimulatedMotionOverride(1);
    Serial.println("[WOKWI_SIMULATION] Simulated MPU6050 motion forced ON (1.28g).");
    return;
  }
  if (line.equalsIgnoreCase("SIM MOTION OFF")) {
    gSensors.setSimulatedMotionOverride(0);
    Serial.println("[WOKWI_SIMULATION] Simulated MPU6050 motion forced OFF (1.00g IDLE).");
    return;
  }
  if (line.equalsIgnoreCase("SIM MOTION AUTO")) {
    gSensors.setSimulatedMotionOverride(-1);
    Serial.println("[WOKWI_SIMULATION] Simulated MPU6050 returned to virtual chip.");
    return;
  }
  if (line.equalsIgnoreCase("SIM REP")) {
    gSensors.incrementSimulatedRep();
    Serial.printf("[WOKWI_SIMULATION] Simulated repCount=%u\n", gSensors.getMpuReading().repCount);
    return;
  }
  if (line.equalsIgnoreCase("SIM FAULT ON")) {
    gSensors.setSimulatedFault(true);
    Serial.println("[WOKWI_SIMULATION] Simulated sensor FAULT enabled.");
    return;
  }
  if (line.equalsIgnoreCase("SIM FAULT OFF")) {
    gSensors.setSimulatedFault(false);
    Serial.println("[WOKWI_SIMULATION] Simulated sensor FAULT cleared.");
    return;
  }
  if (line.equalsIgnoreCase("TEST_REPLAY")) {
    String result;
    const bool ok = gComms.testReplayProtection(result);
    Serial.printf("[WOKWI_SIMULATION][REPLAY_TEST] %s -> %s\n", ok ? "PASS" : "FAIL", result.c_str());
    return;
  }
#endif

  Serial.printf("[CONSOLE] Unknown command: %s (type HELP)\n", line.c_str());
}

void pollSerialConsole() {
  while (Serial.available() > 0) {
    const char ch = static_cast<char>(Serial.read());
    if (ch == '\r' || ch == '\n') {
      if (!gSerialLineBuffer.isEmpty()) {
        handleSerialCommand(gSerialLineBuffer);
        gSerialLineBuffer = "";
      }
    } else if (gSerialLineBuffer.length() < 240) {
      gSerialLineBuffer += ch;
    }
  }
}
}

void setup() {
  Serial.begin(115200);
  delay(200);

  gLogger.log(LogSeverity::WARN, "BOOT_START", "Main", "SmartGym ESP32-C3 initializing...");

#if WOKWI_SIMULATION == 1
  pinMode(SIM_PIN_SAFETY_LED, OUTPUT);
  pinMode(SIM_PIN_LINK_LED, OUTPUT);
  digitalWrite(SIM_PIN_SAFETY_LED, HIGH);
  digitalWrite(SIM_PIN_LINK_LED, LOW);
  Serial.println("=================================================================");
  Serial.println("  SMARTGYM WOKWI SIMULATION MODE ACTIVE (WOKWI_SIMULATION=1)");
  Serial.println("  ACTUATOR_PINS_VERIFIED=0 | MOTOR_DRIVER_VERIFIED=0 | POS=0");
  Serial.println("  Sensors are SIMULATED. Physical motors remain LOCKED.");
  Serial.println("=================================================================");
#endif

  // 1. Hardware safety & motor lockout FIRST before any network setup
  gEstop.begin();
  gMotor.begin(&gLogger);
  gSensors.begin();
  gPosition.begin(PositionMode::UNVERIFIED);

  // 2. Load device credentials from NVS (provisioned during user pairing)
  if (!gAuth.begin()) {
#if WOKWI_SIMULATION == 1
    const String envDevId = String(SMARTGYM_SIM_DEVICE_ID);
    const String envSecret = String(SMARTGYM_SIM_DEVICE_SECRET);
    if (!envDevId.isEmpty() && !envSecret.isEmpty()) {
      gAuth.saveCredentials(envDevId, envSecret);
      Serial.printf("[WOKWI_SIMULATION] Provisioned test deviceId=%s from build env.\n", envDevId.c_str());
    } else {
      gLogger.log(
        LogSeverity::WARN,
        "DEVICE_UNPROVISIONED",
        "DeviceAuthentication",
        "No NVS device credentials. Pair in Machine Control UI, then run: PAIR <deviceId> <deviceSecret>"
      );
    }
#else
    gLogger.log(
      LogSeverity::WARN,
      "DEVICE_UNPROVISIONED",
      "DeviceAuthentication",
      "No NVS device credentials found. Pair via SmartGym Machine Control."
    );
#endif
  }

  // 3. Connect WiFi + NTP clock (required for TLS certificate dates & HMAC replay protection)
  if (gWifi.begin(SMARTGYM_WIFI_SSID, SMARTGYM_WIFI_PASSWORD)) {
    configTime(0, 0, "pool.ntp.org", "time.google.com", "time.cloudflare.com");
    Serial.printf("[WIFI] Connected to %s (RSSI: %d dBm)\n",
      SMARTGYM_WIFI_SSID, gWifi.getRssiDbm());
    gComms.waitForNtpSync(6000);
  } else {
    gLogger.log(LogSeverity::WARN, "WIFI_NOT_CONFIGURED", "WiFiManager", "WiFi unavailable.");
  }

  const String serverUrl = resolveInitialServerUrl();
  gComms.begin(serverUrl, &gAuth);
  Serial.printf("[COMMS] Target SmartGym server: %s\n",
    serverUrl.isEmpty() ? "(not set — use URL <url>)" : serverUrl.c_str());

  if (gWifi.isConnected() && !gComms.isClockSynced() && !serverUrl.isEmpty()) {
    gComms.syncClockFromServerDate();
  }

  printSerialHelp();
}

void loop() {
  pollSerialConsole();
  gWifi.maintainConnection();
  gEstop.update();
  gSensors.sample();
  gPosition.update();

  // Fail-safe disconnect / E-stop cutoff on every loop iteration
  if (!gWifi.isConnected() || gEstop.isEngaged()) {
    if (gMotor.isRunning()) {
      gMotor.stopImmediately("Connectivity loss or E-Stop engaged");
    }
  }

#if WOKWI_SIMULATION == 1
  digitalWrite(SIM_PIN_SAFETY_LED, gEstop.isEngaged() ? HIGH : LOW);
  digitalWrite(SIM_PIN_LINK_LED, (gWifi.isConnected() && gAuth.isProvisioned() && gLastHeartbeatOk) ? HIGH : LOW);
#endif

  if (!gWifi.isConnected() || !gAuth.isProvisioned()) {
    delay(200);
    return;
  }

  const uint32_t now = millis();

  if (!gComms.isClockSynced()) {
    if ((now - gLastClockSyncAttemptMs) >= 5000) {
      gLastClockSyncAttemptMs = now;
      gComms.syncClockFromServerDate();
    }
    delay(150);
    return;
  }

  if ((now - gLastHeartbeatMs) >= HEARTBEAT_INTERVAL_MS) {
    gLastHeartbeatMs = now;
    bool serverSafetyLocked = false;
    gLastHeartbeatOk = gComms.sendHeartbeat(
      FIRMWARE_VERSION,
      gWifi.getRssiDbm(),
      gMotor.isActuatorVerified(),
      gEstop.isEngaged(),
      gEstop.getReason(),
      &serverSafetyLocked
    );
#if WOKWI_SIMULATION == 1
    if (serverSafetyLocked && !gEstop.isEngaged()) {
      gEstop.latchServerSoftwareStop("Software safety lock engaged from SmartGym app.");
      Serial.println("[WOKWI_SIMULATION][ESTOP] Server Software Safety Lock latched locally.");
    }
#else
    if (serverSafetyLocked && !gEstop.isEngaged()) {
      gEstop.latchSoftwareStop("Software safety lock engaged from SmartGym app.");
    }
#endif
    gComms.flushNextError(gLogger);
  }

  if ((now - gLastTelemetryMs) >= TELEMETRY_INTERVAL_MS) {
    gLastTelemetryMs = now;
    const String json = gTelemetry.buildTelemetryJson(gSensors, gPosition, gMotor);
    gComms.sendTelemetry(json);
  }

  if ((now - gLastPollMs) >= COMMAND_POLL_INTERVAL_MS) {
    gLastPollMs = now;
    IncomingPinCommand cmd;
    bool hasCommand = false;
    if (gComms.pollCommands(cmd, hasCommand) && hasCommand) {
      gCommands.processCommand(
        cmd,
        gWifi,
        gEstop,
        gSensors,
        gPosition,
        gMotor,
        gSafety,
        gComms,
        gLogger
      );
    }
  }

  delay(20);
}
