#ifndef SMARTGYM_EMERGENCY_STOP_H
#define SMARTGYM_EMERGENCY_STOP_H

#include <Arduino.h>

class EmergencyStopModule {
public:
  void begin();
  bool isEngaged() const;
  void latchSoftwareStop(const char* reason);
  bool clearLatchIfHardwareReleased();
  String getReason() const;

private:
  volatile bool _hardwareTripped = false;
  bool _softwareLatched = false;
  String _reason;
};

#endif
