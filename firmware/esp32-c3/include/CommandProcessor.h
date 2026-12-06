#ifndef SMARTGYM_COMMAND_PROCESSOR_H
#define SMARTGYM_COMMAND_PROCESSOR_H

#include <Arduino.h>
#include "ErrorLogger.h"
#include "MotorController.h"
#include "PositionController.h"
#include "SafetyController.h"
#include "WiFiManager.h"

struct IncomingPinCommand {
  String commandId;
  String requestId;
  uint8_t pinNumber;
  float requestedWeightKg;
  uint16_t targetReps;
  String expiresAtIso;
};

class FirebaseCommunicationModule;

class CommandProcessorModule {
public:
  void processCommand(
    const IncomingPinCommand& cmd,
    const WiFiManagerModule& wifi,
    const EmergencyStopModule& estop,
    const SensorManagerModule& sensors,
    const PositionControllerModule& position,
    MotorControllerModule& motor,
    const SafetyControllerModule& safety,
    FirebaseCommunicationModule& comms,
    ErrorLoggerModule& logger
  );

private:
  static constexpr size_t HISTORY_SIZE = 12;
  String _processedRequestIds[HISTORY_SIZE];
  size_t _historyCursor = 0;
  bool wasRequestSeen(const String& requestId) const;
  void rememberRequest(const String& requestId);
};

#endif
