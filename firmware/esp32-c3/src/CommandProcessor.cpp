#include "CommandProcessor.h"
#include "FirebaseCommunication.h"
#include "hardware_config.h"

bool CommandProcessorModule::wasRequestSeen(const String& requestId) const {
  for (size_t i = 0; i < HISTORY_SIZE; ++i) {
    if (_processedRequestIds[i] == requestId) {
      return true;
    }
  }
  return false;
}

void CommandProcessorModule::rememberRequest(const String& requestId) {
  _processedRequestIds[_historyCursor] = requestId;
  _historyCursor = (_historyCursor + 1) % HISTORY_SIZE;
}

void CommandProcessorModule::processCommand(
  const IncomingPinCommand& cmd,
  const WiFiManagerModule& wifi,
  const EmergencyStopModule& estop,
  const SensorManagerModule& sensors,
  const PositionControllerModule& position,
  MotorControllerModule& motor,
  const SafetyControllerModule& safety,
  FirebaseCommunicationModule& comms,
  ErrorLoggerModule& logger
) {
  if (cmd.requestId.isEmpty() || wasRequestSeen(cmd.requestId)) {
    return;
  }
  rememberRequest(cmd.requestId);

  comms.sendCommandAck(cmd.commandId, "ACCEPTED", 0, 0.0f, "Command accepted for safety validation.");

  const SafetyCheckResult check = safety.evaluate(
    wifi.isConnected(),
    estop,
    sensors,
    position,
    motor,
    motor.isRunning()
  );

  if (!check.safeToMovePin) {
    logger.log(LogSeverity::WARN, "SAFETY_REJECT", "CommandProcessor", check.blockingReason.c_str());
    comms.sendCommandAck(cmd.commandId, "REJECTED", 0, 0.0f, check.blockingReason);
    return;
  }

  comms.sendCommandAck(cmd.commandId, "EXECUTING", 0, 0.0f, "Actuating selector pin under watchdog.");

  if (!motor.energizeToPin(cmd.pinNumber, &logger)) {
    comms.sendCommandAck(
      cmd.commandId,
      "FAILED",
      0,
      0.0f,
      "Actuator refused energization: motor hardware unverified."
    );
    return;
  }

  const uint32_t started = millis();
  while ((millis() - started) < MOTOR_ACTUATION_MAX_MS) {
    if (!wifi.isConnected()) {
      motor.stopImmediately("Wi-Fi connection lost mid-actuation");
      logger.log(LogSeverity::ERROR, "WIFI_DROP_ABORT", "CommandProcessor", "Wi-Fi lost during actuation.");
      comms.sendCommandAck(cmd.commandId, "FAILED", 0, 0.0f, "Aborted due to Wi-Fi disconnect.");
      return;
    }
    if (estop.isEngaged()) {
      motor.stopImmediately("E-Stop triggered mid-actuation");
      comms.sendCommandAck(cmd.commandId, "FAILED", 0, 0.0f, "Aborted by Emergency Stop.");
      return;
    }
    if (motor.readMotorCurrentMa() >= MOTOR_OVERCURRENT_MA) {
      motor.stopImmediately("Motor overcurrent");
      comms.sendCommandAck(cmd.commandId, "FAILED", 0, 0.0f, "Aborted due to motor overcurrent.");
      return;
    }
    if (position.getVerifiedActivePin() == cmd.pinNumber) {
      motor.stopImmediately("Target pin reached");
      comms.sendCommandAck(
        cmd.commandId,
        "COMPLETED",
        cmd.pinNumber,
        cmd.requestedWeightKg,
        "Verified target selector pin engagement."
      );
      return;
    }
    delay(20);
  }

  motor.stopImmediately("Actuation timeout");
  comms.sendCommandAck(cmd.commandId, "FAILED", 0, 0.0f, "Motor timeout before target pin verification.");
}
