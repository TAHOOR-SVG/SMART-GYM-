#ifndef SMARTGYM_WIFI_MANAGER_H
#define SMARTGYM_WIFI_MANAGER_H

#include <Arduino.h>

class WiFiManagerModule {
public:
  bool begin(const char* defaultSsid, const char* defaultPassword, uint32_t timeoutMs = 15000);
  bool configureCredentials(const String& ssid, const String& password, uint32_t timeoutMs = 15000);
  void clearCredentials();
  void maintainConnection();
  bool hasConfiguredSsid() const;
  bool isConnected() const;
  int32_t getRssiDbm() const;
  String getSsid() const;
  String getLocalIp() const;
  String getMacAddress() const;

private:
  String _ssid;
  String _password;
  uint32_t _lastReconnectAttemptMs = 0;

  bool connectWithTimeout(uint32_t timeoutMs);
};

#endif
