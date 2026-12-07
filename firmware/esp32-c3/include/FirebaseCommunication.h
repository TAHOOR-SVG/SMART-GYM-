#ifndef SMARTGYM_FIREBASE_COMMUNICATION_H
#define SMARTGYM_FIREBASE_COMMUNICATION_H

#include <Arduino.h>
#include "CommandProcessor.h"
#include "DeviceAuthentication.h"
#include "ErrorLogger.h"

class FirebaseCommunicationModule {
public:
  void begin(const String& serverBaseUrl, DeviceAuthenticationModule* auth);
  void setServerBaseUrl(const String& serverBaseUrl);
  String getServerBaseUrl() const;
  bool isClockSynced() const;
  bool waitForNtpSync(uint32_t timeoutMs = 6000);
  bool syncClockFromServerDate();
  bool sendHeartbeat(
    const char* firmwareVersion,
    int32_t rssiDbm,
    bool actuatorVerified,
    bool eStopEngaged,
    const String& safetyReason,
    bool* outServerSafetyLocked = nullptr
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

#if WOKWI_SIMULATION == 1
  bool testReplayProtection(String& outResult);
#endif

private:
  String _baseUrl;
  DeviceAuthenticationModule* _auth = nullptr;
  bool postSignedJson(const String& path, const String& jsonBody, String& outResponse, int* outHttpCode = nullptr);
  bool getSigned(const String& path, String& outResponse, int* outHttpCode = nullptr);
};

#endif
