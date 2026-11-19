#ifndef SMARTGYM_SENSOR_MANAGER_H
#define SMARTGYM_SENSOR_MANAGER_H

#include <Arduino.h>

enum class SensorHealth : uint8_t {
  UNVERIFIED = 0,
  CALIBRATING = 1,
  HEALTHY = 2,
  FAULT = 3
};

struct MpuReading {
  SensorHealth health = SensorHealth::UNVERIFIED;
  float accelMagnitudeG = 0.0f;
  bool motionDetected = false;
  uint16_t repCount = 0;
  const char* repPhase = "IDLE";
};

struct TofReading {
  SensorHealth health = SensorHealth::UNVERIFIED;
  int32_t distanceMm = -1;
  int32_t baselineRestMm = -1;
  bool stackAtRest = false;
  bool loadDetected = false;
};

class SensorManagerModule {
public:
  void begin();
  void sample();
  MpuReading getMpuReading() const;
  TofReading getTofReading() const;
  const char* healthToString(SensorHealth h) const;

private:
  bool _i2cReady = false;
  MpuReading _mpu;
  TofReading _tof;
};

#endif
