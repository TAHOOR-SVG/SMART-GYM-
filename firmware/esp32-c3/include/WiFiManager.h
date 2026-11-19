#ifndef SMARTGYM_WIFI_MANAGER_H
#define SMARTGYM_WIFI_MANAGER_H

#include <Arduino.h>

class WiFiManagerModule {
public:
  bool begin(const char* ssid, const char* password, uint32_t timeoutMs = 15000);
  void maintainConnection();
  bool isConnected() const;
  int32_t getRssiDbm() const;
  String getMacAddress() const;

private:
  String _ssid;
  String _password;
  uint32_t _lastReconnectAttemptMs = 0;
};

#endif
