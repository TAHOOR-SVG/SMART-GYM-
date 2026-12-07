#include "DeviceTelemetry.h"
#include "hardware_config.h"
#include <ArduinoJson.h>

String DeviceTelemetryModule::buildTelemetryJson(
  const SensorManagerModule& sensors,
  const PositionControllerModule& position,
  const MotorControllerModule& motor
) const {
  const MpuReading mpu = sensors.getMpuReading();
  const TofReading tof = sensors.getTofReading();

  JsonDocument doc;
#if WOKWI_SIMULATION == 1
  doc["simulated"] = true;
  doc["telemetrySource"] = "WOKWI_SIMULATION";
#else
  doc["simulated"] = false;
  doc["telemetrySource"] = "HARDWARE";
#endif

  JsonObject mpuObj = doc["mpu6050"].to<JsonObject>();
  mpuObj["status"] = sensors.healthToString(mpu.health);
  mpuObj["accelMagnitudeG"] = mpu.accelMagnitudeG;
  mpuObj["motionDetected"] = mpu.motionDetected;
  mpuObj["repPhase"] = mpu.repPhase;
  mpuObj["repCount"] = mpu.repCount;

  JsonObject tofObj = doc["tof"].to<JsonObject>();
  tofObj["status"] = sensors.healthToString(tof.health);
  if (tof.distanceMm >= 0) tofObj["distanceMm"] = tof.distanceMm;
  else tofObj["distanceMm"] = nullptr;
  if (tof.baselineRestMm >= 0) tofObj["baselineRestMm"] = tof.baselineRestMm;
  else tofObj["baselineRestMm"] = nullptr;
  tofObj["stackAtRest"] = tof.stackAtRest;
  tofObj["loadDetected"] = tof.loadDetected;

  JsonObject posObj = doc["positionFeedback"].to<JsonObject>();
  posObj["mode"] = position.modeToString();
  posObj["status"] = sensors.healthToString(position.getHealth());
  posObj["calibrated"] = position.isCalibrated();
  if (position.getVerifiedActivePin() >= 1 && position.getVerifiedActivePin() <= 4) {
    posObj["activePin"] = position.getVerifiedActivePin();
  } else {
    posObj["activePin"] = nullptr;
  }
  posObj["motorCurrentMa"] = motor.readMotorCurrentMa();

  String output;
  serializeJson(doc, output);
  return output;
}
