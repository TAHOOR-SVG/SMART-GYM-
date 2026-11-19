#include "FirebaseCommunication.h"
#include <ArduinoJson.h>
#include <HTTPClient.h>
#include <time.h>

namespace {
String currentEpochMsString() {
  struct timeval tv;
  gettimeofday(&tv, nullptr);
  const uint64_t ms = static_cast<uint64_t>(tv.tv_sec) * 1000ULL + (tv.tv_usec / 1000ULL);
  return String(ms);
}
}

void FirebaseCommunicationModule::begin(const String& serverBaseUrl, DeviceAuthenticationModule* auth) {
  _baseUrl = serverBaseUrl;
  _auth = auth;
}

bool FirebaseCommunicationModule::postSignedJson(
  const String& path,
  const String& jsonBody,
  String& outResponse
) {
  if (!_auth || !_auth->isProvisioned() || _baseUrl.isEmpty()) {
    return false;
  }

  HTTPClient http;
  if (!http.begin(_baseUrl + path)) {
    return false;
  }

  const String ts = currentEpochMsString();
  const String sig = _auth->signRequestHex(ts, jsonBody);

  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Id", _auth->getDeviceId());
  http.addHeader("X-Device-Timestamp", ts);
  http.addHeader("X-Device-Signature", sig);

  const int code = http.POST(jsonBody);
  if (code > 0) {
    outResponse = http.getString();
  }
  http.end();
  return code >= 200 && code < 300;
}

bool FirebaseCommunicationModule::getSigned(const String& path, String& outResponse) {
  if (!_auth || !_auth->isProvisioned() || _baseUrl.isEmpty()) {
    return false;
  }

  HTTPClient http;
  if (!http.begin(_baseUrl + path)) {
    return false;
  }

  const String ts = currentEpochMsString();
  const String sig = _auth->signRequestHex(ts, "");

  http.addHeader("X-Device-Id", _auth->getDeviceId());
  http.addHeader("X-Device-Timestamp", ts);
  http.addHeader("X-Device-Signature", sig);

  const int code = http.GET();
  if (code > 0) {
    outResponse = http.getString();
  }
  http.end();
  return code >= 200 && code < 300;
}

bool FirebaseCommunicationModule::sendHeartbeat(
  const char* firmwareVersion,
  int32_t rssiDbm,
  bool actuatorVerified,
  bool eStopEngaged,
  const String& safetyReason
) {
  JsonDocument doc;
  doc["firmwareVersion"] = firmwareVersion;
  doc["wifiRssiDbm"] = rssiDbm;
  doc["actuatorVerified"] = actuatorVerified;
  doc["eStopEngaged"] = eStopEngaged;
  if (!safetyReason.isEmpty()) doc["safetyLockReason"] = safetyReason;
  else doc["safetyLockReason"] = nullptr;

  String body, resp;
  serializeJson(doc, body);
  return postSignedJson("/api/devices/esp32/heartbeat", body, resp);
}

bool FirebaseCommunicationModule::sendTelemetry(const String& telemetryJson) {
  String resp;
  return postSignedJson("/api/devices/esp32/telemetry", telemetryJson, resp);
}

bool FirebaseCommunicationModule::pollCommands(IncomingPinCommand& outCmd, bool& hasCommand) {
  hasCommand = false;
  String resp;
  if (!getSigned("/api/devices/esp32/poll", resp)) {
    return false;
  }

  JsonDocument doc;
  if (deserializeJson(doc, resp) != DeserializationError::Ok) {
    return false;
  }

  JsonArray arr = doc["commands"].as<JsonArray>();
  if (arr.isNull() || arr.size() == 0) {
    return true;
  }

  JsonObject first = arr[0];
  outCmd.commandId = first["commandId"] | "";
  outCmd.requestId = first["requestId"] | "";
  outCmd.pinNumber = first["pinNumber"] | 0;
  outCmd.requestedWeightKg = first["requestedWeightKg"] | 0.0f;
  outCmd.targetReps = first["targetReps"] | 0;
  outCmd.expiresAtIso = first["expiresAt"] | "";
  hasCommand = !outCmd.commandId.isEmpty();
  return true;
}

bool FirebaseCommunicationModule::sendCommandAck(
  const String& commandId,
  const char* status,
  uint8_t verifiedPin,
  float verifiedWeightKg,
  const String& reason
) {
  JsonDocument doc;
  doc["commandId"] = commandId;
  doc["status"] = status;
  if (verifiedPin >= 1 && verifiedPin <= 4) {
    doc["verifiedPin"] = verifiedPin;
    doc["verifiedWeightKg"] = verifiedWeightKg;
  }
  if (!reason.isEmpty()) {
    doc["reason"] = reason;
  }

  String body, resp;
  serializeJson(doc, body);
  return postSignedJson("/api/devices/esp32/ack", body, resp);
}

bool FirebaseCommunicationModule::flushNextError(ErrorLoggerModule& logger) {
  FirmwareErrorRecord rec;
  if (!logger.peekNextUnreported(rec)) {
    return true;
  }

  JsonDocument doc;
  doc["code"] = rec.code;
  doc["severity"] = logger.severityToString(rec.severity);
  doc["message"] = rec.message;
  doc["module"] = rec.module;

  String body, resp;
  serializeJson(doc, body);
  if (postSignedJson("/api/devices/esp32/errors", body, resp)) {
    logger.markOldestReported();
    return true;
  }
  return false;
}
