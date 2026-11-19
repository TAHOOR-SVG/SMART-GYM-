#include <Arduino.h>
#include <time.h>

#include "hardware_config.h"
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
constexpr char FIRMWARE_VERSION[] = "0.4.0-esp32c3";

// Configure via build flags or NVS provisioning; never commit credentials here.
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
}

void setup() {
  Serial.begin(115200);
  delay(200);

  gLogger.log(LogSeverity::WARN, "BOOT_START", "Main", "SmartGym ESP32-C3 initializing...");

  // 1. Hardware safety & motor lockout FIRST before any network setup
  gEstop.begin();
  gMotor.begin(&gLogger);
  gSensors.begin();
  gPosition.begin(PositionMode::UNVERIFIED);

  // 2. Load device credentials from NVS (provisioned during user pairing)
  if (!gAuth.begin()) {
    gLogger.log(
      LogSeverity::WARN,
      "DEVICE_UNPROVISIONED",
      "DeviceAuthentication",
      "No NVS device credentials found. Pair via SmartGym Machine Control."
    );
  }

  // 3. Connect WiFi + NTP clock (required for HMAC replay protection)
  if (gWifi.begin(SMARTGYM_WIFI_SSID, SMARTGYM_WIFI_PASSWORD)) {
    configTime(0, 0, "pool.ntp.org", "time.google.com");
  } else {
    gLogger.log(LogSeverity::WARN, "WIFI_NOT_CONFIGURED", "WiFiManager", "WiFi unavailable.");
  }

  gComms.begin(SMARTGYM_SERVER_URL, &gAuth);
}

void loop() {
  gWifi.maintainConnection();
  gSensors.sample();
  gPosition.update();

  // Fail-safe disconnect / E-stop cutoff on every loop iteration
  if (!gWifi.isConnected() || gEstop.isEngaged()) {
    if (gMotor.isRunning()) {
      gMotor.stopImmediately("Connectivity loss or E-Stop engaged");
    }
  }

  if (!gWifi.isConnected() || !gAuth.isProvisioned()) {
    delay(250);
    return;
  }

  const uint32_t now = millis();

  if ((now - gLastHeartbeatMs) >= HEARTBEAT_INTERVAL_MS) {
    gLastHeartbeatMs = now;
    gComms.sendHeartbeat(
      FIRMWARE_VERSION,
      gWifi.getRssiDbm(),
      gMotor.isActuatorVerified(),
      gEstop.isEngaged(),
      gEstop.getReason()
    );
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
        gWifi.isConnected(),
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
