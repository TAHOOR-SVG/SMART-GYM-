#ifndef SMARTGYM_SAFETY_CONTROLLER_H
#define SMARTGYM_SAFETY_CONTROLLER_H

#include <Arduino.h>
#include "EmergencyStop.h"
#include "MotorController.h"
#include "PositionController.h"
#include "SensorManager.h"

struct SafetyCheckResult {
  bool safeToMovePin = false;
  String blockingReason;
};

class SafetyControllerModule {
public:
  SafetyCheckResult evaluate(
    bool wifiConnected,
    const EmergencyStopModule& estop,
    const SensorManagerModule& sensors,
    const PositionControllerModule& position,
    const MotorControllerModule& motor,
    bool commandInFlight
  ) const;
};

#endif
