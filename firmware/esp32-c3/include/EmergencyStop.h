#ifndef SMARTGYM_EMERGENCY_STOP_H
#define SMARTGYM_EMERGENCY_STOP_H

#include <Arduino.h>

class EmergencyStopModule {
public:
  void begin();
  void update();
  bool isEngaged() const;
  void latchSoftwareStop(const char* reason);
  void latchServerSoftwareStop(const char* reason);
  bool clearLatchIfHardwareReleased();
  bool clearSoftwareLatch();
  String getReason() const;

#if WOKWI_SIMULATION == 1
  bool clearSimulationLatch();
#endif

private:
  volatile bool _hardwareTripped = false;
  bool _softwareLatched = false;
  bool _serverSoftwareLocked = false;
  String _reason;
#if WOKWI_SIMULATION == 1
  bool _simButtonLatched = false;
  int _lastBtnState = HIGH;
  uint32_t _lastBtnDebounceMs = 0;
#endif
};

#endif
