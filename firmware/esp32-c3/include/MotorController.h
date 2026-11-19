#ifndef SMARTGYM_MOTOR_CONTROLLER_H
#define SMARTGYM_MOTOR_CONTROLLER_H

#include <Arduino.h>
#include "ErrorLogger.h"

class MotorControllerModule {
public:
  void begin(ErrorLoggerModule* logger);
  bool isActuatorVerified() const;
  bool energizeToPin(uint8_t targetPin, ErrorLoggerModule* logger);
  void stopImmediately(const char* reason);
  bool isRunning() const;
  uint16_t readMotorCurrentMa() const;

private:
  bool _running = false;
  uint32_t _runStartedMs = 0;
};

#endif
