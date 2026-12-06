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
#if WOKWI_SIMULATION == 1
  Wire.begin(SIM_PIN_I2C_SDA, SIM_PIN_I2C_SCL);
  _i2cReady = true;

  gMpuFound = gMpu.begin();
  _mpu.health = SensorHealth::HEALTHY;
  _mpu.accelMagnitudeG = 1.0f;
  _mpu.motionDetected = false;
  _mpu.repPhase = "IDLE";

  pinMode(SIM_PIN_TOF_POT, INPUT);
  gTofFound = false; // Wokwi uses simulated potentiometer on SIM_PIN_TOF_POT for ToF lift
  _tof.baselineRestMm = 120;
  _tof.distanceMm = 120;
  _tof.stackAtRest = true;
  _tof.loadDetected = false;
  _tof.health = SensorHealth::HEALTHY;

  Serial.printf(
    "[WOKWI_SIMULATION] Simulated sensors ready (virtual MPU6050=%s on GPIO%d/GPIO%d, pot-ToF on GPIO%d). Values are SIMULATED.\n",
    gMpuFound ? "detected" : "software-fallback",
    SIM_PIN_I2C_SDA,
    SIM_PIN_I2C_SCL,
    SIM_PIN_TOF_POT
  );
#else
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
#endif
}

void SensorManagerModule::sample() {
#if WOKWI_SIMULATION == 1
  if (_simFault) {
    _mpu.health = SensorHealth::FAULT;
    _mpu.accelMagnitudeG = 0.0f;
    _mpu.motionDetected = true;
    _mpu.repPhase = "FAULT";

    _tof.health = SensorHealth::FAULT;
    _tof.stackAtRest = false;
    _tof.loadDetected = true;
    return;
  }

  // 1. Simulated MPU6050 (virtual Wokwi I2C chip or serial override)
  if (_simMotionOverride == 1) {
    _mpu.accelMagnitudeG = 1.28f;
    _mpu.motionDetected = true;
    _mpu.repPhase = "CONCENTRIC";
    _mpu.health = SensorHealth::HEALTHY;
  } else if (_simMotionOverride == 0) {
    _mpu.accelMagnitudeG = 1.00f;
    _mpu.motionDetected = false;
    _mpu.repPhase = "IDLE";
    _mpu.health = SensorHealth::HEALTHY;
  } else if (gMpuFound) {
    sensors_event_t accel, gyro, temp;
    gMpu.getEvent(&accel, &gyro, &temp);
    const float gMag = sqrtf(
      accel.acceleration.x * accel.acceleration.x +
      accel.acceleration.y * accel.acceleration.y +
      accel.acceleration.z * accel.acceleration.z
    ) / 9.80665f;
    if (!isfinite(gMag) || gMag < 0.05f) {
      _mpu.accelMagnitudeG = 1.00f;
      _mpu.motionDetected = false;
      _mpu.repPhase = "IDLE";
      _mpu.health = SensorHealth::HEALTHY;
    } else {
      const float deltaFrom1G = fabsf(gMag - 1.0f);
      _mpu.accelMagnitudeG = gMag;
      _mpu.motionDetected = deltaFrom1G > MPU_STILLNESS_THRESHOLD_G;
      _mpu.repPhase = _mpu.motionDetected ? "CONCENTRIC" : "IDLE";
      _mpu.health = SensorHealth::HEALTHY;
    }
  } else {
    _mpu.accelMagnitudeG = 1.00f;
    _mpu.motionDetected = false;
    _mpu.repPhase = "IDLE";
    _mpu.health = SensorHealth::HEALTHY;
  }

  // 2. Simulated ToF stack displacement via Wokwi potentiometer (0..4095 -> 120..620mm) or override
  _tof.baselineRestMm = 120;
  if (_simStackOverride == 1) {
    _tof.distanceMm = 340;
  } else if (_simStackOverride == 0) {
    _tof.distanceMm = 120;
  } else {
    const int rawAdc = analogRead(SIM_PIN_TOF_POT);
    const int32_t liftMm = (static_cast<int32_t>(rawAdc) * 500L) / 4095L;
    _tof.distanceMm = _tof.baselineRestMm + liftMm;
  }
  const int32_t deltaMm = abs(_tof.distanceMm - _tof.baselineRestMm);
  _tof.stackAtRest = deltaMm <= TOF_REST_TOLERANCE_MM;
  _tof.loadDetected = !_tof.stackAtRest;
  _tof.health = SensorHealth::HEALTHY;
  return;
#else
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
    if (!isfinite(gMag) || gMag < 0.05f) {
      _mpu.accelMagnitudeG = 0.0f;
      _mpu.motionDetected = true;
      _mpu.repPhase = "FAULT";
      _mpu.health = SensorHealth::FAULT;
    } else {
      const float deltaFrom1G = fabsf(gMag - 1.0f);
      _mpu.accelMagnitudeG = gMag;
      _mpu.motionDetected = deltaFrom1G > MPU_STILLNESS_THRESHOLD_G;
      _mpu.repPhase = _mpu.motionDetected ? "CONCENTRIC" : "IDLE";
      _mpu.health = SensorHealth::HEALTHY;
    }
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
#endif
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

bool SensorManagerModule::isSimulated() const {
#if WOKWI_SIMULATION == 1
  return true;
#else
  return false;
#endif
}

#if WOKWI_SIMULATION == 1
void SensorManagerModule::setSimulatedStackOverride(int8_t mode) {
  _simStackOverride = mode;
}

void SensorManagerModule::setSimulatedMotionOverride(int8_t mode) {
  _simMotionOverride = mode;
}

void SensorManagerModule::setSimulatedFault(bool fault) {
  _simFault = fault;
}

void SensorManagerModule::incrementSimulatedRep() {
  _mpu.repCount += 1;
}
#endif
