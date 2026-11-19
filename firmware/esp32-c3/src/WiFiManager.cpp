#include "WiFiManager.h"
#include <WiFi.h>

bool WiFiManagerModule::begin(const char* ssid, const char* password, uint32_t timeoutMs) {
  _ssid = ssid ? ssid : "";
  _password = password ? password : "";

  if (_ssid.isEmpty()) {
    return false;
  }

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(_ssid.c_str(), _password.c_str());

  const uint32_t started = millis();
  while (WiFi.status() != WL_CONNECTED && (millis() - started) < timeoutMs) {
    delay(250);
  }
  return WiFi.status() == WL_CONNECTED;
}

void WiFiManagerModule::maintainConnection() {
  if (WiFi.status() == WL_CONNECTED || _ssid.isEmpty()) {
    return;
  }
  const uint32_t now = millis();
  if ((now - _lastReconnectAttemptMs) >= 10000) {
    _lastReconnectAttemptMs = now;
    WiFi.disconnect(false);
    WiFi.begin(_ssid.c_str(), _password.c_str());
  }
}

bool WiFiManagerModule::isConnected() const {
  return WiFi.status() == WL_CONNECTED;
}

int32_t WiFiManagerModule::getRssiDbm() const {
  return isConnected() ? WiFi.RSSI() : -120;
}

String WiFiManagerModule::getMacAddress() const {
  return WiFi.macAddress();
}
