#include "FirebaseCommunication.h"
#include "hardware_config.h"
#include "root_ca_certs.h"
#if WOKWI_SIMULATION == 1
#include "wokwi_sim_config.h"
#endif
#include <ArduinoJson.h>
#include <HTTPClient.h>
#include <WiFiClient.h>
#include <WiFiClientSecure.h>
#include <esp_random.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/time.h>
#include <time.h>

namespace {
constexpr time_t MIN_VALID_EPOCH_SEC = 1700000000;

String currentEpochMsString() {
  struct timeval tv;
  gettimeofday(&tv, nullptr);
  if (tv.tv_sec < MIN_VALID_EPOCH_SEC) {
    return "";
  }
  const uint64_t ms =
    static_cast<uint64_t>(tv.tv_sec) * 1000ULL + static_cast<uint64_t>(tv.tv_usec / 1000ULL);
  char buf[24];
  snprintf(buf, sizeof(buf), "%llu", static_cast<unsigned long long>(ms));
  return String(buf);
}

String generateNonceHex() {
  const uint32_t r1 = esp_random();
  const uint32_t r2 = esp_random();
  char buf[17];
  snprintf(buf, sizeof(buf), "%08lx%08lx", static_cast<unsigned long>(r1), static_cast<unsigned long>(r2));
  return String(buf);
}

int monthFromAbbr(const char* mon) {
  static const char* MONTHS[12] = {
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
  };
  for (int i = 0; i < 12; ++i) {
    if (strncmp(mon, MONTHS[i], 3) == 0) return i + 1;
  }
  return -1;
}

// Howard Hinnant civil-from-days inverse for UTC epoch seconds
int64_t daysFromCivil(int64_t y, int m, int d) {
  y -= m <= 2;
  const int64_t era = (y >= 0 ? y : y - 399) / 400;
  const unsigned yoe = static_cast<unsigned>(y - era * 400);
  const unsigned doy = (153 * (m + (m > 2 ? -3 : 9)) + 2) / 5 + d - 1;
  const unsigned doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
  return era * 146097 + static_cast<int64_t>(doe) - 719468;
}

bool parseHttpDateToEpoch(const String& dateHeader, time_t& outSec) {
  // Format: "Sun, 06 Dec 2026 12:15:00 GMT"
  char mon[4] = {0};
  int day = 0, year = 0, hour = 0, min = 0, sec = 0;
  const int commaIdx = dateHeader.indexOf(',');
  const char* p = commaIdx >= 0 ? dateHeader.c_str() + commaIdx + 1 : dateHeader.c_str();
  if (sscanf(p, " %d %3s %d %d:%d:%d", &day, mon, &year, &hour, &min, &sec) != 6) {
    return false;
  }
  const int month = monthFromAbbr(mon);
  if (month < 1 || year < 2023) return false;

  const int64_t days = daysFromCivil(year, month, day);
  const int64_t totalSec = days * 86400LL + hour * 3600LL + min * 60LL + sec;
  if (totalSec < MIN_VALID_EPOCH_SEC) return false;
  outSec = static_cast<time_t>(totalSec);
  return true;
}

void configureSecureClient(WiFiClientSecure& secureClient) {
#ifdef SMARTGYM_ROOT_CA_PEM
  secureClient.setCACert(SMARTGYM_ROOT_CA_PEM);
#else
  secureClient.setCACert(SMARTGYM_DEFAULT_CA_BUNDLE_PEM);
#endif
}

bool beginHttpConnection(
  HTTPClient& http,
  WiFiClient& plainClient,
  WiFiClientSecure& secureClient,
  const String& fullUrl
) {
  http.setTimeout(8000);
  http.setReuse(false);
  if (fullUrl.startsWith("https://")) {
    configureSecureClient(secureClient);
    return http.begin(secureClient, fullUrl);
  }
  return http.begin(plainClient, fullUrl);
}
}

void FirebaseCommunicationModule::begin(const String& serverBaseUrl, DeviceAuthenticationModule* auth) {
  setServerBaseUrl(serverBaseUrl);
  _auth = auth;
}

void FirebaseCommunicationModule::setServerBaseUrl(const String& serverBaseUrl) {
  _baseUrl = serverBaseUrl;
  _baseUrl.trim();
  while (_baseUrl.endsWith("/")) {
    _baseUrl.remove(_baseUrl.length() - 1);
  }
}

String FirebaseCommunicationModule::getServerBaseUrl() const {
  return _baseUrl;
}

bool FirebaseCommunicationModule::isClockSynced() const {
  struct timeval tv;
  gettimeofday(&tv, nullptr);
  return tv.tv_sec >= MIN_VALID_EPOCH_SEC;
}

bool FirebaseCommunicationModule::waitForNtpSync(uint32_t timeoutMs) {
  if (isClockSynced()) {
    return true;
  }
  const uint32_t started = millis();
  while ((millis() - started) < timeoutMs) {
    if (isClockSynced()) {
      Serial.println("[NTP] UTC clock synchronized via SNTP.");
      return true;
    }
    delay(200);
  }
  Serial.println("[NTP] SNTP sync wait timed out; will attempt server Date header fallback if available.");
  return false;
}

bool FirebaseCommunicationModule::syncClockFromServerDate() {
  if (_baseUrl.isEmpty()) return false;

  WiFiClient plainClient;
  WiFiClientSecure secureClient;
  HTTPClient http;
  if (!beginHttpConnection(http, plainClient, secureClient, _baseUrl + "/api/coach/health")) {
    return false;
  }

  const char* headerKeys[] = { "Date" };
  http.collectHeaders(headerKeys, 1);
  const int code = http.GET();
  const String dateHeader = http.header("Date");
  http.end();

  if (code <= 0 || dateHeader.isEmpty()) {
    return false;
  }

  time_t serverEpochSec = 0;
  if (!parseHttpDateToEpoch(dateHeader, serverEpochSec)) {
    return false;
  }

  struct timeval tv;
  tv.tv_sec = serverEpochSec;
  tv.tv_usec = 0;
  settimeofday(&tv, nullptr);
  Serial.printf("[CLOCK] Synchronized UTC time via server Date header (%s).\n", dateHeader.c_str());
  return true;
}

bool FirebaseCommunicationModule::postSignedJson(
  const String& path,
  const String& jsonBody,
  String& outResponse,
  int* outHttpCode
) {
  if (!_auth || !_auth->isProvisioned() || _baseUrl.isEmpty()) {
    return false;
  }

  const String ts = currentEpochMsString();
  if (ts.isEmpty()) {
    return false;
  }

  WiFiClient plainClient;
  WiFiClientSecure secureClient;
  HTTPClient http;
  if (!beginHttpConnection(http, plainClient, secureClient, _baseUrl + path)) {
    return false;
  }

  const String sig = _auth->signRequestHex(ts, jsonBody);
  const String nonce = generateNonceHex();

  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Id", _auth->getDeviceId());
  http.addHeader("X-Device-Timestamp", ts);
  http.addHeader("X-Device-Nonce", nonce);
  http.addHeader("X-Device-Signature", sig);

  const int code = http.POST(jsonBody);
  if (outHttpCode) *outHttpCode = code;
  if (code > 0) {
    outResponse = http.getString();
  }
  http.end();

  if (code < 200 || code >= 300) {
    if (code <= 0) {
      Serial.printf("[COMMS] POST %s transport error (%d): %s\n",
        path.c_str(), code, HTTPClient::errorToString(code).c_str());
    } else {
      Serial.printf("[COMMS] POST %s failed (HTTP %d): %s\n", path.c_str(), code, outResponse.c_str());
      if (code == 401 && outResponse.indexOf("timestamp") >= 0) {
        Serial.println("[CLOCK] Backend rejected timestamp skew; resyncing UTC time from server Date header...");
        syncClockFromServerDate();
      }
    }
    return false;
  }
  return true;
}

bool FirebaseCommunicationModule::getSigned(
  const String& path,
  String& outResponse,
  int* outHttpCode
) {
  if (!_auth || !_auth->isProvisioned() || _baseUrl.isEmpty()) {
    return false;
  }

  const String ts = currentEpochMsString();
  if (ts.isEmpty()) {
    return false;
  }

  WiFiClient plainClient;
  WiFiClientSecure secureClient;
  HTTPClient http;
  if (!beginHttpConnection(http, plainClient, secureClient, _baseUrl + path)) {
    return false;
  }

  const String sig = _auth->signRequestHex(ts, "");
  const String nonce = generateNonceHex();

  http.addHeader("X-Device-Id", _auth->getDeviceId());
  http.addHeader("X-Device-Timestamp", ts);
  http.addHeader("X-Device-Nonce", nonce);
  http.addHeader("X-Device-Signature", sig);

  const int code = http.GET();
  if (outHttpCode) *outHttpCode = code;
  if (code > 0) {
    outResponse = http.getString();
  }
  http.end();

  if (code < 200 || code >= 300) {
    if (code <= 0) {
      Serial.printf("[COMMS] GET %s transport error (%d): %s\n",
        path.c_str(), code, HTTPClient::errorToString(code).c_str());
    } else {
      Serial.printf("[COMMS] GET %s failed (HTTP %d): %s\n", path.c_str(), code, outResponse.c_str());
      if (code == 401 && outResponse.indexOf("timestamp") >= 0) {
        Serial.println("[CLOCK] Backend rejected timestamp skew; resyncing UTC time from server Date header...");
        syncClockFromServerDate();
      }
    }
    return false;
  }
  return true;
}

bool FirebaseCommunicationModule::sendHeartbeat(
  const char* firmwareVersion,
  int32_t rssiDbm,
  bool actuatorVerified,
  bool eStopEngaged,
  const String& safetyReason,
  bool* outServerSafetyLocked
) {
  if (outServerSafetyLocked) *outServerSafetyLocked = false;

  JsonDocument doc;
  doc["firmwareVersion"] = firmwareVersion;
  doc["wifiRssiDbm"] = rssiDbm;
  doc["actuatorVerified"] = actuatorVerified;
  doc["eStopEngaged"] = eStopEngaged;
  if (!safetyReason.isEmpty()) doc["safetyLockReason"] = safetyReason;
  else doc["safetyLockReason"] = nullptr;

  String body, resp;
  serializeJson(doc, body);
  if (!postSignedJson("/api/devices/esp32/heartbeat", body, resp)) {
    return false;
  }

  if (outServerSafetyLocked) {
    JsonDocument respDoc;
    if (deserializeJson(respDoc, resp) == DeserializationError::Ok) {
      const char* status = respDoc["status"] | "";
      *outServerSafetyLocked = (strcmp(status, "SAFETY_LOCKED") == 0);
    }
  }
  return true;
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

#if WOKWI_SIMULATION == 1
bool FirebaseCommunicationModule::testReplayProtection(String& outResult) {
  if (!_auth || !_auth->isProvisioned() || _baseUrl.isEmpty() || !isClockSynced()) {
    outResult = "Cannot run replay test: device unprovisioned, server URL empty, or clock unsynced.";
    return false;
  }

  const String ts = currentEpochMsString();
  const String nonce = generateNonceHex();
  const String body =
    "{\"firmwareVersion\":\"0.4.0-esp32c3-wokwi-sim\",\"actuatorVerified\":false,\"eStopEngaged\":false}";
  const String sig = _auth->signRequestHex(ts, body);

  auto sendOnce = [&](int& outCode, String& outResp) {
    WiFiClient plainClient;
    WiFiClientSecure secureClient;
    HTTPClient http;
    if (!beginHttpConnection(http, plainClient, secureClient, _baseUrl + "/api/devices/esp32/heartbeat")) {
      outCode = -1;
      outResp = "HTTP begin failed";
      return;
    }
    http.addHeader("Content-Type", "application/json");
    http.addHeader("X-Device-Id", _auth->getDeviceId());
    http.addHeader("X-Device-Timestamp", ts);
    http.addHeader("X-Device-Nonce", nonce);
    http.addHeader("X-Device-Signature", sig);
    outCode = http.POST(body);
    outResp = outCode > 0 ? http.getString() : "";
    http.end();
  };

  int code1 = 0, code2 = 0;
  String resp1, resp2;
  sendOnce(code1, resp1);
  sendOnce(code2, resp2);

  outResult = "First=" + String(code1) + ", Replayed=" + String(code2) + " (" + resp2 + ")";
  return code1 == 200 && code2 == 401;
}
#endif
