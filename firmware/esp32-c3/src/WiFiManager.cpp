#include "WiFiManager.h"
#include "hardware_config.h"
#include <Preferences.h>
#include <WiFi.h>

namespace {
constexpr char WIFI_PREFS_NS[] = "smartgym_cfg";
constexpr char KEY_WIFI_SSID[] = "wifiSsid";
constexpr char KEY_WIFI_PASS[] = "wifiPass";
}

bool WiFiManagerModule::begin(const char* defaultSsid, const char* defaultPassword, uint32_t timeoutMs) {
  String savedSsid = "";
  String savedPass = "";

#if WOKWI_SIMULATION == 0
  Preferences prefs;
  if (prefs.begin(WIFI_PREFS_NS, true)) {
    savedSsid = prefs.getString(KEY_WIFI_SSID, "");
    savedPass = prefs.getString(KEY_WIFI_PASS, "");
    prefs.end();
  }
#endif

  if (!savedSsid.isEmpty()) {
    _ssid = savedSsid;
    _password = savedPass;
  } else {
    _ssid = defaultSsid ? String(defaultSsid) : String("");
    _password = defaultPassword ? String(defaultPassword) : String("");
    _ssid.trim();
  }

  if (_ssid.isEmpty()) {
    return false;
  }

  return connectWithTimeout(timeoutMs);
}

bool WiFiManagerModule::configureCredentials(
  const String& ssid,
  const String& password,
  uint32_t timeoutMs
) {
  String cleanSsid = ssid;
  cleanSsid.trim();
  if (cleanSsid.isEmpty()) {
    return false;
  }

  _ssid = cleanSsid;
  _password = password;

  Preferences prefs;
  if (prefs.begin(WIFI_PREFS_NS, false)) {
    prefs.putString(KEY_WIFI_SSID, _ssid);
    prefs.putString(KEY_WIFI_PASS, _password);
    prefs.end();
  }

  WiFi.disconnect(true, false);
  delay(100);
  return connectWithTimeout(timeoutMs);
}

void WiFiManagerModule::clearCredentials() {
  Preferences prefs;
  if (prefs.begin(WIFI_PREFS_NS, false)) {
    prefs.remove(KEY_WIFI_SSID);
    prefs.remove(KEY_WIFI_PASS);
    prefs.end();
  }
  _ssid = "";
  _password = "";
  WiFi.disconnect(true, false);
}

bool WiFiManagerModule::connectWithTimeout(uint32_t timeoutMs) {
  if (_ssid.isEmpty()) {
    return false;
  }

  WiFi.mode(WIFI_STA);
  // Disable Wi-Fi modem sleep on ESP32-C3 so TLS/HTTPS handshakes remain responsive
  WiFi.setSleep(false);
  WiFi.setAutoReconnect(true);
  WiFi.begin(_ssid.c_str(), _password.c_str());

  const uint32_t started = millis();
  while (WiFi.status() != WL_CONNECTED && (millis() - started) < timeoutMs) {
    delay(250);
  }
  _lastReconnectAttemptMs = millis();
  return WiFi.status() == WL_CONNECTED;
}

void WiFiManagerModule::maintainConnection() {
  if (WiFi.status() == WL_CONNECTED || _ssid.isEmpty()) {
    return;
  }
  const uint32_t now = millis();
  if ((now - _lastReconnectAttemptMs) >= 12000) {
    _lastReconnectAttemptMs = now;
    WiFi.disconnect(false);
    WiFi.begin(_ssid.c_str(), _password.c_str());
  }
}

bool WiFiManagerModule::hasConfiguredSsid() const {
  return !_ssid.isEmpty();
}

bool WiFiManagerModule::isConnected() const {
  return WiFi.status() == WL_CONNECTED;
}

int32_t WiFiManagerModule::getRssiDbm() const {
  return isConnected() ? WiFi.RSSI() : -120;
}

String WiFiManagerModule::getSsid() const {
  return _ssid;
}

String WiFiManagerModule::getLocalIp() const {
  return isConnected() ? WiFi.localIP().toString() : String("0.0.0.0");
}

String WiFiManagerModule::getMacAddress() const {
  return WiFi.macAddress();
}
