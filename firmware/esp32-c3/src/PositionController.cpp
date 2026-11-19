#include "PositionController.h"
#include "hardware_config.h"

void PositionControllerModule::begin(PositionMode mode) {
  _mode = mode;

#if POSITION_SENSOR_VERIFIED == 0
  _mode = PositionMode::UNVERIFIED;
  _health = SensorHealth::UNVERIFIED;
  _calibrated = false;
  _activePin = 0;
  return;
#else
  if (_mode == PositionMode::LIMIT_SWITCHES) {
    if (PIN_LIMIT_PIN_1 != UNASSIGNED_GPIO) pinMode(PIN_LIMIT_PIN_1, INPUT_PULLUP);
    if (PIN_LIMIT_PIN_2 != UNASSIGNED_GPIO) pinMode(PIN_LIMIT_PIN_2, INPUT_PULLUP);
    if (PIN_LIMIT_PIN_3 != UNASSIGNED_GPIO) pinMode(PIN_LIMIT_PIN_3, INPUT_PULLUP);
    if (PIN_LIMIT_PIN_4 != UNASSIGNED_GPIO) pinMode(PIN_LIMIT_PIN_4, INPUT_PULLUP);
    _health = SensorHealth::HEALTHY;
    _calibrated = true;
  } else if (_mode == PositionMode::ENCODER || _mode == PositionMode::HALL_EFFECT) {
    _health = SensorHealth::CALIBRATING;
    _calibrated = false;
  } else {
    _health = SensorHealth::UNVERIFIED;
    _calibrated = false;
  }
#endif
}

void PositionControllerModule::update() {
#if POSITION_SENSOR_VERIFIED == 0
  _activePin = 0;
  _calibrated = false;
  _health = SensorHealth::UNVERIFIED;
  return;
#else
  if (_mode == PositionMode::LIMIT_SWITCHES) {
    if (PIN_LIMIT_PIN_1 != UNASSIGNED_GPIO && digitalRead(PIN_LIMIT_PIN_1) == LOW) _activePin = 1;
    else if (PIN_LIMIT_PIN_2 != UNASSIGNED_GPIO && digitalRead(PIN_LIMIT_PIN_2) == LOW) _activePin = 2;
    else if (PIN_LIMIT_PIN_3 != UNASSIGNED_GPIO && digitalRead(PIN_LIMIT_PIN_3) == LOW) _activePin = 3;
    else if (PIN_LIMIT_PIN_4 != UNASSIGNED_GPIO && digitalRead(PIN_LIMIT_PIN_4) == LOW) _activePin = 4;
    else _activePin = 0;
  }
#endif
}

bool PositionControllerModule::isCalibrated() const {
  return _calibrated;
}

SensorHealth PositionControllerModule::getHealth() const {
  return _health;
}

uint8_t PositionControllerModule::getVerifiedActivePin() const {
  return _activePin;
}

PositionMode PositionControllerModule::getMode() const {
  return _mode;
}

const char* PositionControllerModule::modeToString() const {
  switch (_mode) {
    case PositionMode::ENCODER:
      return "encoder";
    case PositionMode::HALL_EFFECT:
      return "hall_effect";
    case PositionMode::LIMIT_SWITCHES:
      return "limit_switches";
    default:
      return "unverified";
  }
}
