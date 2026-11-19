#include "EmergencyStop.h"
#include "hardware_config.h"

namespace {
EmergencyStopModule* gEstopInstance = nullptr;
volatile bool gInterruptTripped = false;

void IRAM_ATTR onEstopEdge() {
  gInterruptTripped = true;
}
}

void EmergencyStopModule::begin() {
  gEstopInstance = this;
  if (PIN_ESTOP_SENSE != UNASSIGNED_GPIO) {
    pinMode(PIN_ESTOP_SENSE, INPUT_PULLUP);
    // Normally-Closed (NC) switch opens on press -> HIGH triggers E-Stop
    _hardwareTripped = (digitalRead(PIN_ESTOP_SENSE) == HIGH);
    attachInterrupt(digitalPinToInterrupt(PIN_ESTOP_SENSE), onEstopEdge, RISING);
  } else {
    // Hardware E-stop GPIO not wired/verified yet — fail-safe default stays latched until verified
    _softwareLatched = true;
    _reason = "E-Stop sense pin unassigned; safety latch held until hardware wiring is verified.";
  }
}

bool EmergencyStopModule::isEngaged() const {
  if (PIN_ESTOP_SENSE != UNASSIGNED_GPIO) {
    if (gInterruptTripped || digitalRead(PIN_ESTOP_SENSE) == HIGH) {
      return true;
    }
  }
  return _hardwareTripped || _softwareLatched;
}

void EmergencyStopModule::latchSoftwareStop(const char* reason) {
  _softwareLatched = true;
  _reason = reason ? String(reason) : String("Software Emergency Stop engaged.");
}

bool EmergencyStopModule::clearLatchIfHardwareReleased() {
  if (PIN_ESTOP_SENSE == UNASSIGNED_GPIO) {
    return false;
  }
  if (digitalRead(PIN_ESTOP_SENSE) == HIGH) {
    return false;
  }
  gInterruptTripped = false;
  _hardwareTripped = false;
  _softwareLatched = false;
  _reason = "";
  return true;
}

String EmergencyStopModule::getReason() const {
  if (gInterruptTripped || _hardwareTripped) {
    return "Physical Emergency Stop NC loop opened.";
  }
  return _reason;
}
