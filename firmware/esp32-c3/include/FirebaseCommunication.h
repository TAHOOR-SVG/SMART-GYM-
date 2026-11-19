#ifndef SMARTGYM_FIREBASE_COMMUNICATION_H
#define SMARTGYM_FIREBASE_COMMUNICATION_H

#include <Arduino.h>
#include "CommandProcessor.h"
#include "DeviceAuthentication.h"
#include "ErrorLogger.h"

class FirebaseCommunicationModule {
public:
  void begin(const String& serverBaseUrl, DeviceAuthenticationModule* auth);
  bool sendHeartbeat(
    const char* firmwareVersion,
    int32_t rssiDbm,
    bool actuatorVerified,
    bool eStopEngaged,
    const String& safetyReason
  );
  bool sendTelemetry(const String& telemetryJson);
  bool pollCommands(IncomingPinCommand& outCmd, bool& hasCommand);
  bool sendCommandAck(
    const String& commandId,
    const char* status,
    uint8_t verifiedPin,
    float verifiedWeightKg,
    const String& reason
  );
  bool flushNextError(ErrorLoggerModule& logger);

private:
  String _baseUrl;
  DeviceAuthenticationModule* _auth = nullptr;
  bool postSignedJson(const String& path, const String& jsonBody, String& outResponse);
  bool getSigned(const String& path, String& outResponse);
};

#endif
