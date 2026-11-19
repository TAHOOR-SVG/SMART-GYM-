#ifndef SMARTGYM_POSITION_CONTROLLER_H
#define SMARTGYM_POSITION_CONTROLLER_H

#include <Arduino.h>
#include "SensorManager.h"

enum class PositionMode : uint8_t {
  UNVERIFIED = 0,
  ENCODER = 1,
  HALL_EFFECT = 2,
  LIMIT_SWITCHES = 3
};

class PositionControllerModule {
public:
  void begin(PositionMode mode);
  void update();
  bool isCalibrated() const;
  SensorHealth getHealth() const;
  uint8_t getVerifiedActivePin() const; // 0 = unknown, 1..4 = verified
  PositionMode getMode() const;
  const char* modeToString() const;

private:
  PositionMode _mode = PositionMode::UNVERIFIED;
  SensorHealth _health = SensorHealth::UNVERIFIED;
  bool _calibrated = false;
  uint8_t _activePin = 0;
};

#endif
