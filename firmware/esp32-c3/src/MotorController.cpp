#include "MotorController.h"
#include "hardware_config.h"

void MotorControllerModule::begin(ErrorLoggerModule* logger) {
  _running = false;
  _runStartedMs = 0;

  if (!isActuatorVerified()) {
    if (logger) {
      logger->log(
        LogSeverity::WARN,
        "ACTUATOR_UNVERIFIED",
        "MotorController",
        "Actuator pins and motor driver are unverified; all motor outputs locked OFF."
      );
    }
    return;
  }

  if (PIN_MOTOR_IN1 != UNASSIGNED_GPIO) {
    pinMode(PIN_MOTOR_IN1, OUTPUT);
    digitalWrite(PIN_MOTOR_IN1, LOW);
  }
  if (PIN_MOTOR_IN2 != UNASSIGNED_GPIO) {
    pinMode(PIN_MOTOR_IN2, OUTPUT);
    digitalWrite(PIN_MOTOR_IN2, LOW);
  }
  if (PIN_MOTOR_PWM != UNASSIGNED_GPIO) {
    pinMode(PIN_MOTOR_PWM, OUTPUT);
    digitalWrite(PIN_MOTOR_PWM, LOW);
  }
  if (PIN_MOTOR_SLEEP != UNASSIGNED_GPIO) {
    pinMode(PIN_MOTOR_SLEEP, OUTPUT);
    digitalWrite(PIN_MOTOR_SLEEP, LOW);
  }
}

bool MotorControllerModule::isActuatorVerified() const {
  return (ACTUATOR_PINS_VERIFIED == 1) &&
         (MOTOR_DRIVER_VERIFIED == 1) &&
         (PIN_MOTOR_IN1 != UNASSIGNED_GPIO) &&
         (PIN_MOTOR_IN2 != UNASSIGNED_GPIO);
}

bool MotorControllerModule::energizeToPin(uint8_t targetPin, ErrorLoggerModule* logger) {
  if (!isActuatorVerified()) {
    stopImmediately("Actuator configuration unverified");
    if (logger) {
      logger->log(
        LogSeverity::ERROR,
        "MOTOR_LOCKED_UNVERIFIED",
        "MotorController",
        "Refused motor energization because ACTUATOR_PINS_VERIFIED/MOTOR_DRIVER_VERIFIED is 0."
      );
    }
    return false;
  }

  if (targetPin < 1 || targetPin > 4) {
    stopImmediately("Invalid target pin");
    return false;
  }

  // Motor actuation logic is gated behind verified hardware bench calibration.
  _running = true;
  _runStartedMs = millis();
  return true;
}

void MotorControllerModule::stopImmediately(const char* /*reason*/) {
  _running = false;
  if (PIN_MOTOR_PWM != UNASSIGNED_GPIO) digitalWrite(PIN_MOTOR_PWM, LOW);
  if (PIN_MOTOR_IN1 != UNASSIGNED_GPIO) digitalWrite(PIN_MOTOR_IN1, LOW);
  if (PIN_MOTOR_IN2 != UNASSIGNED_GPIO) digitalWrite(PIN_MOTOR_IN2, LOW);
  if (PIN_MOTOR_SLEEP != UNASSIGNED_GPIO) digitalWrite(PIN_MOTOR_SLEEP, LOW);
}

bool MotorControllerModule::isRunning() const {
  return _running;
}

uint16_t MotorControllerModule::readMotorCurrentMa() const {
  if (PIN_MOTOR_CURRENT_SENSE == UNASSIGNED_GPIO) {
    return 0;
  }
  const int rawAdc = analogRead(PIN_MOTOR_CURRENT_SENSE);
  // Placeholder linear scale; calibrate against chosen shunt amplifier before enabling.
  return static_cast<uint16_t>(rawAdc);
}
