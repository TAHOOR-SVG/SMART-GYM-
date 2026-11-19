#include "SensorManager.h"
#include "hardware_config.h"
#include <Wire.h>
#include <Adafruit_MPU6050.h>
#include <Adafruit_VL53L0X.h>
#include <math.h>

namespace {
Adafruit_MPU6050 gMpu;
Adafruit_VL53L0X gTof;
bool gMpuFound = false;
bool gTofFound = false;
}

void SensorManagerModule::begin() {
  if (PIN_I2C_SDA == UNASSIGNED_GPIO || PIN_I2C_SCL == UNASSIGNED_GPIO) {
    _i2cReady = false;
    _mpu.health = SensorHealth::UNVERIFIED;
    _tof.health = SensorHealth::UNVERIFIED;
    return;
  }

  Wire.begin(PIN_I2C_SDA, PIN_I2C_SCL);
  _i2cReady = true;

  gMpuFound = gMpu.begin();
  _mpu.health = gMpuFound ? SensorHealth::HEALTHY : SensorHealth::FAULT;

  gTofFound = gTof.begin();
  _tof.health = gTofFound ? SensorHealth::CALIBRATING : SensorHealth::FAULT;
}

void SensorManagerModule::sample() {
  if (!_i2cReady) {
    return;
  }

  if (gMpuFound) {
    sensors_event_t accel, gyro, temp;
    gMpu.getEvent(&accel, &gyro, &temp);
    const float gMag = sqrtf(
      accel.acceleration.x * accel.acceleration.x +
      accel.acceleration.y * accel.acceleration.y +
      accel.acceleration.z * accel.acceleration.z
    ) / 9.80665f;
    const float deltaFrom1G = fabsf(gMag - 1.0f);
    _mpu.accelMagnitudeG = gMag;
    _mpu.motionDetected = deltaFrom1G > MPU_STILLNESS_THRESHOLD_G;
    _mpu.repPhase = _mpu.motionDetected ? "CONCENTRIC" : "IDLE";
    _mpu.health = SensorHealth::HEALTHY;
  }

  if (gTofFound) {
    VL53L0X_RangingMeasurementData_t measure;
    gTof.rangingTest(&measure, false);
    if (measure.RangeStatus != 4) {
      _tof.distanceMm = measure.RangeMilliMeter;
      if (_tof.baselineRestMm < 0) {
        _tof.baselineRestMm = _tof.distanceMm;
      }
      const int32_t liftMm = abs(_tof.distanceMm - _tof.baselineRestMm);
      _tof.stackAtRest = liftMm <= TOF_REST_TOLERANCE_MM;
      _tof.loadDetected = !_tof.stackAtRest;
      _tof.health = SensorHealth::HEALTHY;
    } else {
      _tof.stackAtRest = false;
      _tof.loadDetected = true;
      _tof.health = SensorHealth::FAULT;
    }
  }
}

MpuReading SensorManagerModule::getMpuReading() const {
  return _mpu;
}

TofReading SensorManagerModule::getTofReading() const {
  return _tof;
}

const char* SensorManagerModule::healthToString(SensorHealth h) const {
  switch (h) {
    case SensorHealth::HEALTHY:
      return "HEALTHY";
    case SensorHealth::CALIBRATING:
      return "CALIBRATING";
    case SensorHealth::FAULT:
      return "FAULT";
    default:
      return "UNVERIFIED";
  }
}
