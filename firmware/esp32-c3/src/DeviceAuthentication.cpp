#include "DeviceAuthentication.h"
#include <Preferences.h>
#include <mbedtls/md.h>

namespace {
constexpr char NVS_NAMESPACE[] = "smartgym_auth";
}

bool DeviceAuthenticationModule::begin() {
  Preferences prefs;
  if (!prefs.begin(NVS_NAMESPACE, true)) {
    return false;
  }
  _deviceId = prefs.getString("deviceId", "");
  _deviceSecret = prefs.getString("deviceSecret", "");
  prefs.end();
  return isProvisioned();
}

bool DeviceAuthenticationModule::isProvisioned() const {
  return !_deviceId.isEmpty() && !_deviceSecret.isEmpty();
}

String DeviceAuthenticationModule::getDeviceId() const {
  return _deviceId;
}

bool DeviceAuthenticationModule::saveCredentials(const String& deviceId, const String& deviceSecret) {
  Preferences prefs;
  if (!prefs.begin(NVS_NAMESPACE, false)) {
    return false;
  }
  prefs.putString("deviceId", deviceId);
  prefs.putString("deviceSecret", deviceSecret);
  prefs.end();
  _deviceId = deviceId;
  _deviceSecret = deviceSecret;
  return true;
}

void DeviceAuthenticationModule::clearCredentials() {
  Preferences prefs;
  if (prefs.begin(NVS_NAMESPACE, false)) {
    prefs.clear();
    prefs.end();
  }
  _deviceId = "";
  _deviceSecret = "";
}

String DeviceAuthenticationModule::signRequestHex(const String& timestampMs, const String& body) const {
  if (!isProvisioned()) return "";

  const String message = timestampMs + "." + body;
  uint8_t hmac[32] = {0};

  mbedtls_md_context_t ctx;
  mbedtls_md_init(&ctx);
  const mbedtls_md_info_t* mdInfo = mbedtls_md_info_from_type(MBEDTLS_MD_SHA256);
  mbedtls_md_setup(&ctx, mdInfo, 1);
  mbedtls_md_hmac_starts(
    &ctx,
    reinterpret_cast<const unsigned char*>(_deviceSecret.c_str()),
    _deviceSecret.length()
  );
  mbedtls_md_hmac_update(
    &ctx,
    reinterpret_cast<const unsigned char*>(message.c_str()),
    message.length()
  );
  mbedtls_md_hmac_finish(&ctx, hmac);
  mbedtls_md_free(&ctx);

  char hexOut[65];
  for (int i = 0; i < 32; ++i) {
    sprintf(hexOut + (i * 2), "%02x", hmac[i]);
  }
  hexOut[64] = '\0';
  return String(hexOut);
}
