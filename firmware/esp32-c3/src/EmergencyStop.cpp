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
#if WOKWI_SIMULATION == 1
  pinMode(SIM_PIN_ESTOP_BTN, INPUT_PULLUP);
  _lastBtnState = digitalRead(SIM_PIN_ESTOP_BTN);
  _simButtonLatched = false;
  _serverSoftwareLocked = false;
  _softwareLatched = false;
  _hardwareTripped = false;
  _reason = "";
  Serial.println("[WOKWI_SIMULATION] Virtual E-Stop button initialized on GPIO6 (released). Motor actuators remain UNVERIFIED/LOCKED.");
#else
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
#endif
}

void EmergencyStopModule::update() {
#if WOKWI_SIMULATION == 1
  const int reading = digitalRead(SIM_PIN_ESTOP_BTN);
  const uint32_t now = millis();
  if (reading != _lastBtnState && (now - _lastBtnDebounceMs) >= 60) {
    _lastBtnDebounceMs = now;
    _lastBtnState = reading;
    // Active LOW momentary pushbutton toggles virtual E-Stop latch in Wokwi
    if (reading == LOW) {
      if (!_simButtonLatched) {
        _simButtonLatched = true;
        _softwareLatched = true;
        _reason = "[SIMULATION] Virtual E-Stop button pressed in Wokwi.";
        Serial.println("[WOKWI_SIMULATION][ESTOP] Virtual E-Stop ENGAGED.");
      } else if (!_serverSoftwareLocked) {
        _simButtonLatched = false;
        _softwareLatched = false;
        _reason = "";
        Serial.println("[WOKWI_SIMULATION][ESTOP] Virtual E-Stop RELEASED (actuators remain unverified).");
      } else {
        Serial.println("[WOKWI_SIMULATION][ESTOP] Server Software Safety Lock is active.");
      }
    }
  }
#endif
}

bool EmergencyStopModule::isEngaged() const {
#if WOKWI_SIMULATION == 1
  return _hardwareTripped || _softwareLatched || _simButtonLatched || _serverSoftwareLocked;
#else
  if (PIN_ESTOP_SENSE != UNASSIGNED_GPIO) {
    if (gInterruptTripped || digitalRead(PIN_ESTOP_SENSE) == HIGH) {
      return true;
    }
  }
  return _hardwareTripped || _softwareLatched;
#endif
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

#if WOKWI_SIMULATION == 1
void EmergencyStopModule::latchServerSoftwareStop(const char* reason) {
  _serverSoftwareLocked = true;
  _softwareLatched = true;
  _reason = reason ? String(reason) : String("Server Software Safety Lock active.");
}

bool EmergencyStopModule::clearSimulationLatch() {
  if (_serverSoftwareLocked) {
    return false;
  }
  _simButtonLatched = false;
  _softwareLatched = false;
  _hardwareTripped = false;
  _reason = "";
  return true;
}
#endif
