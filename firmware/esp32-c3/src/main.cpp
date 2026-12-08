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

// Configure via build env vars or NVS/Serial provisioning; never hardcode credentials here.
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
bool gSyncImmediateRequested = true;
bool gPrevWifiConnected = false;
String gSerialLineBuffer;

String resolveInitialServerUrl() {
  Preferences prefs;
  String savedUrl = "";
  if (prefs.begin("smartgym_cfg", true)) {
    savedUrl = prefs.getString("serverUrl", "");
    prefs.end();
  }
  savedUrl.trim();
  if (!savedUrl.isEmpty()) return savedUrl;

  String buildUrl = String(SMARTGYM_SERVER_URL);
  buildUrl.trim();
  if (!buildUrl.isEmpty()) return buildUrl;

#if WOKWI_SIMULATION == 1
  return String(SMARTGYM_DEFAULT_SIM_SERVER_URL);
#else
  return String(SMARTGYM_DEFAULT_PROD_SERVER_URL);
#endif
}

void saveServerUrlPreference(const String& url) {
  Preferences prefs;
  if (prefs.begin("smartgym_cfg", false)) {
    prefs.putString("serverUrl", url);
    prefs.end();
  }
}

void startSntpSync() {
  configTime(0, 0, "pool.ntp.org", "time.google.com", "time.cloudflare.com");
}

void triggerImmediateBackendSync() {
  gSyncImmediateRequested = true;
}

void printSerialHelp() {
  Serial.println("\n=== SmartGym ESP32-C3 Serial Console ===");
  Serial.println("  HELP                         - Show available commands");
  Serial.println("  STATUS                       - Print device, Wi-Fi, safety & sensor status");
  Serial.println("  WIFI <ssid>|<password>       - Save Wi-Fi credentials in NVS & connect");
  Serial.println("  CLEAR_WIFI                   - Erase saved Wi-Fi credentials from NVS");
  Serial.println("  PAIR <deviceId> <secret>     - Save NVS credentials from Machine Control");
  Serial.println("  UNPAIR                       - Clear stored device NVS credentials");
  Serial.println("  URL <https://server-url>     - Set SmartGym backend URL");
  Serial.println("  ESTOP                        - Engage local software E-Stop latch");
  Serial.println("  RELEASE_ESTOP                - Release local latch (unless HW/server locked)");
  Serial.println("  REBOOT                       - Safely restart ESP32-C3 controller");
#if WOKWI_SIMULATION == 1
  Serial.println("  --- Wokwi Simulation Controls (Actuators remain UNVERIFIED=0) ---");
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
  Serial.println("Mode: PRODUCTION HARDWARE TELEMETRY (ACTUATORS SAFETY-LOCKED)");
#endif
  Serial.printf("Firmware: %s\n", FIRMWARE_VERSION);
  Serial.printf("Safety Gates: ACTUATOR_PINS_VERIFIED=%d, MOTOR_DRIVER_VERIFIED=%d, POSITION_SENSOR_VERIFIED=%d\n",
    ACTUATOR_PINS_VERIFIED, MOTOR_DRIVER_VERIFIED, POSITION_SENSOR_VERIFIED);
  Serial.printf("Wi-Fi: %s (SSID: %s | IP: %s | RSSI: %d dBm | MAC: %s)\n",
    gWifi.isConnected() ? "CONNECTED" : "DISCONNECTED",
    gWifi.hasConfiguredSsid() ? gWifi.getSsid().c_str() : "not set",
    gWifi.getLocalIp().c_str(),
    gWifi.getRssiDbm(),
    gWifi.getMacAddress().c_str());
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

void handleWifiCommand(const String& rest) {
  String ssid = "";
  String password = "";
  const int pipeIdx = rest.indexOf('|');
  if (pipeIdx > 0) {
    ssid = rest.substring(0, pipeIdx);
    password = rest.substring(pipeIdx + 1);
  } else {
    const int spaceIdx = rest.indexOf(' ');
    if (spaceIdx > 0) {
      ssid = rest.substring(0, spaceIdx);
      password = rest.substring(spaceIdx + 1);
    } else {
      ssid = rest;
    }
  }
  ssid.trim();
  if (ssid.isEmpty()) {
    Serial.println("[WIFI] Usage: WIFI <ssid>|<password>  (or WIFI <ssid> for open networks)");
    return;
  }

  Serial.printf("[WIFI] Saving NVS Wi-Fi credentials and connecting to \"%s\"...\n", ssid.c_str());
  if (gWifi.configureCredentials(ssid, password, 15000)) {
    gPrevWifiConnected = true;
    Serial.printf("[WIFI] Connected! IP=%s RSSI=%d dBm\n",
      gWifi.getLocalIp().c_str(), gWifi.getRssiDbm());
    startSntpSync();
    if (!gComms.waitForNtpSync(5000)) {
      gComms.syncClockFromServerDate();
    }
    triggerImmediateBackendSync();
  } else {
    gPrevWifiConnected = false;
    Serial.println("[WIFI] Saved credentials to NVS, connection still pending (will auto-retry every 12s).");
  }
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
  if (line.startsWith("WIFI ") || line.startsWith("wifi ")) {
    handleWifiCommand(line.substring(5));
    return;
  }
  if (line.equalsIgnoreCase("CLEAR_WIFI")) {
    gWifi.clearCredentials();
    gPrevWifiConnected = false;
    gLastHeartbeatOk = false;
    Serial.println("[WIFI] Cleared NVS Wi-Fi credentials.");
    return;
  }
  if (line.equalsIgnoreCase("REBOOT")) {
    gMotor.stopImmediately("Serial reboot requested");
    Serial.println("[SYS] Restarting ESP32-C3...");
    delay(150);
    ESP.restart();
    return;
  }
  if (line.equalsIgnoreCase("UNPAIR")) {
    gAuth.clearCredentials();
    gLastHeartbeatOk = false;
    Serial.println("[AUTH] Cleared stored deviceId and deviceSecret from NVS.");
    return;
  }
  if (line.startsWith("PAIR ") || line.startsWith("pair ")) {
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
      gLastHeartbeatOk = false;
      triggerImmediateBackendSync();
      Serial.printf("[AUTH] Saved NVS credentials for deviceId=%s. Syncing with %s...\n",
        devId.c_str(), gComms.getServerBaseUrl().c_str());
    } else {
      Serial.println("[AUTH] Failed to write NVS credentials.");
    }
    return;
  }
  if (line.startsWith("URL ") || line.startsWith("url ")) {
    String url = line.substring(4);
    url.trim();
    if (!url.startsWith("http://") && !url.startsWith("https://")) {
      Serial.println("[COMMS] URL must start with http:// or https://");
      return;
    }
    gComms.setServerBaseUrl(url);
    saveServerUrlPreference(gComms.getServerBaseUrl());
    triggerImmediateBackendSync();
    Serial.printf("[COMMS] Updated backend URL to %s\n", gComms.getServerBaseUrl().c_str());
    return;
  }
  if (line.equalsIgnoreCase("ESTOP")) {
    gEstop.latchSoftwareStop("Software E-Stop latched via Serial console.");
    triggerImmediateBackendSync();
    Serial.println("[ESTOP] Software E-Stop ENGAGED.");
    return;
  }
  if (line.equalsIgnoreCase("RELEASE_ESTOP")) {
#if WOKWI_SIMULATION == 1
    const bool ok = gEstop.clearSimulationLatch();
#else
    const bool ok = gEstop.clearSoftwareLatch();
#endif
    if (ok) {
      triggerImmediateBackendSync();
      Serial.println("[ESTOP] Local E-Stop latch RELEASED (actuators remain unverified).");
    } else {
      Serial.println("[ESTOP] Cannot release: physical NC E-Stop open or server safety lock active.");
    }
    return;
  }

#if WOKWI_SIMULATION == 1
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
  delay(250);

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
#else
  Serial.println("=================================================================");
  Serial.println("  SMARTGYM ESP32-C3 PRODUCTION TELEMETRY FIRMWARE");
  Serial.println("  ACTUATOR_PINS_VERIFIED=0 | MOTOR_DRIVER_VERIFIED=0 | POS=0");
  Serial.println("  Physical motor outputs remain LOCKED until bench verification.");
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
      "No NVS device credentials found. Pair in SmartGym Machine Control, then send: PAIR <deviceId> <deviceSecret>"
    );
#endif
  } else {
    Serial.printf("[AUTH] Loaded provisioned deviceId=%s from NVS.\n", gAuth.getDeviceId().c_str());
  }

  // 3. Configure backend URL (NVS override -> build flag -> production default)
  const String serverUrl = resolveInitialServerUrl();
  gComms.begin(serverUrl, &gAuth);
  Serial.printf("[COMMS] Target SmartGym server: %s\n",
    serverUrl.isEmpty() ? "(not set — use URL <url>)" : serverUrl.c_str());

  // 4. Connect Wi-Fi (NVS credentials or build flags) + NTP clock
  if (gWifi.begin(SMARTGYM_WIFI_SSID, SMARTGYM_WIFI_PASSWORD)) {
    gPrevWifiConnected = true;
    startSntpSync();
    Serial.printf("[WIFI] Connected to %s (IP: %s | RSSI: %d dBm)\n",
      gWifi.getSsid().c_str(), gWifi.getLocalIp().c_str(), gWifi.getRssiDbm());
    if (!gComms.waitForNtpSync(6000) && !serverUrl.isEmpty()) {
      gComms.syncClockFromServerDate();
    }
  } else if (gWifi.hasConfiguredSsid()) {
    gLogger.log(
      LogSeverity::WARN,
      "WIFI_CONNECT_TIMEOUT",
      "WiFiManager",
      "WiFi SSID configured but not connected yet; background reconnect active."
    );
  } else {
    gLogger.log(
      LogSeverity::WARN,
      "WIFI_NOT_CONFIGURED",
      "WiFiManager",
      "No Wi-Fi configured. Send via Serial: WIFI <ssid>|<password>"
    );
  }

  printSerialHelp();
}

void loop() {
  pollSerialConsole();
  gWifi.maintainConnection();
  gEstop.update();
  gSensors.sample();
  gPosition.update();

  const bool wifiNow = gWifi.isConnected();
  if (wifiNow && !gPrevWifiConnected) {
    Serial.printf("[WIFI] Link restored (IP: %s | RSSI: %d dBm)\n",
      gWifi.getLocalIp().c_str(), gWifi.getRssiDbm());
    startSntpSync();
    triggerImmediateBackendSync();
  } else if (!wifiNow && gPrevWifiConnected) {
    Serial.println("[WIFI] Connection lost; holding actuators off and retrying...");
    gLastHeartbeatOk = false;
  }
  gPrevWifiConnected = wifiNow;

  // Fail-safe disconnect / E-stop cutoff on every loop iteration
  if (!wifiNow || gEstop.isEngaged()) {
    if (gMotor.isRunning()) {
      gMotor.stopImmediately("Connectivity loss or E-Stop engaged");
    }
  }

#if WOKWI_SIMULATION == 1
  digitalWrite(SIM_PIN_SAFETY_LED, gEstop.isEngaged() ? HIGH : LOW);
  digitalWrite(SIM_PIN_LINK_LED, (wifiNow && gAuth.isProvisioned() && gLastHeartbeatOk) ? HIGH : LOW);
#endif

  if (!wifiNow || !gAuth.isProvisioned()) {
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

  const bool runNow = gSyncImmediateRequested;
  if (runNow) {
    gSyncImmediateRequested = false;
  }

  if (runNow || (now - gLastHeartbeatMs) >= HEARTBEAT_INTERVAL_MS) {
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
    if (serverSafetyLocked && !gEstop.isEngaged()) {
      gEstop.latchServerSoftwareStop("Software safety lock engaged from SmartGym app.");
      Serial.println("[ESTOP] Server Software Safety Lock latched locally.");
    }
    gComms.flushNextError(gLogger);
  }

  if (runNow || (now - gLastTelemetryMs) >= TELEMETRY_INTERVAL_MS) {
    gLastTelemetryMs = now;
    const String json = gTelemetry.buildTelemetryJson(gSensors, gPosition, gMotor);
    gComms.sendTelemetry(json);
  }

  if (runNow || (now - gLastPollMs) >= COMMAND_POLL_INTERVAL_MS) {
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
