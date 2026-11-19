#include "SafetyController.h"
#include "hardware_config.h"

SafetyCheckResult SafetyControllerModule::evaluate(
  bool wifiConnected,
  const EmergencyStopModule& estop,
  const SensorManagerModule& sensors,
  const PositionControllerModule& position,
  const MotorControllerModule& motor,
  bool commandInFlight
) const {
  SafetyCheckResult out;

  if (!wifiConnected) {
    out.safeToMovePin = false;
    out.blockingReason = "WiFi disconnected — remote commands disabled.";
    return out;
  }
  if (estop.isEngaged()) {
    out.safeToMovePin = false;
    out.blockingReason = estop.getReason();
    return out;
  }
  if (!motor.isActuatorVerified()) {
    out.safeToMovePin = false;
    out.blockingReason = "Actuator pins or motor driver not bench-verified.";
    return out;
  }

  const TofReading tof = sensors.getTofReading();
  const MpuReading mpu = sensors.getMpuReading();

  if (tof.health != SensorHealth::HEALTHY || !tof.stackAtRest || tof.loadDetected) {
    out.safeToMovePin = false;
    out.blockingReason = "ToF indicates weight stack is lifted or unverified.";
    return out;
  }
  if (mpu.health != SensorHealth::HEALTHY || mpu.motionDetected) {
    out.safeToMovePin = false;
    out.blockingReason = "MPU6050 indicates active motion or unverified bus.";
    return out;
  }
  if (position.getHealth() != SensorHealth::HEALTHY || !position.isCalibrated()) {
    out.safeToMovePin = false;
    out.blockingReason = "Position feedback sensor is uncalibrated or unverified.";
    return out;
  }
  if (motor.readMotorCurrentMa() >= MOTOR_OVERCURRENT_MA) {
    out.safeToMovePin = false;
    out.blockingReason = "Motor overcurrent limit exceeded.";
    return out;
  }
  if (commandInFlight) {
    out.safeToMovePin = false;
    out.blockingReason = "Another pin command is currently executing.";
    return out;
  }

  out.safeToMovePin = true;
  out.blockingReason = "";
  return out;
}
