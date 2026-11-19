#ifndef SMARTGYM_DEVICE_AUTH_H
#define SMARTGYM_DEVICE_AUTH_H

#include <Arduino.h>

class DeviceAuthenticationModule {
public:
  bool begin();
  bool isProvisioned() const;
  String getDeviceId() const;
  bool saveCredentials(const String& deviceId, const String& deviceSecret);
  void clearCredentials();
  String signRequestHex(const String& timestampMs, const String& body) const;

private:
  String _deviceId;
  String _deviceSecret;
};

#endif
