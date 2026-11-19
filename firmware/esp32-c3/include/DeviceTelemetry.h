#ifndef SMARTGYM_DEVICE_TELEMETRY_H
#define SMARTGYM_DEVICE_TELEMETRY_H

#include <Arduino.h>
#include "PositionController.h"
#include "SensorManager.h"
#include "MotorController.h"

class DeviceTelemetryModule {
public:
  String buildTelemetryJson(
    const SensorManagerModule& sensors,
    const PositionControllerModule& position,
    const MotorControllerModule& motor
  ) const;
};

#endif
