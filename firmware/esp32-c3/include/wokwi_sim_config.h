#ifndef SMARTGYM_WOKWI_SIM_CONFIG_H
#define SMARTGYM_WOKWI_SIM_CONFIG_H

#if WOKWI_SIMULATION == 1

// Configurable SmartGym backend URL for Wokwi simulation.
// Defaults to Wokwi VS Code Private Gateway -> local SmartGym server on port 3000.
// For cloud Wokwi (wokwi.com) or hosted backend, override at build time with:
//   export SMARTGYM_SERVER_URL="https://your-smartgym-backend-url"
// or at runtime via Serial Monitor command:
//   URL https://your-smartgym-backend-url
#ifndef SMARTGYM_DEFAULT_SIM_SERVER_URL
#define SMARTGYM_DEFAULT_SIM_SERVER_URL "http://host.wokwi.internal:3000"
#endif

// Strict TLS certificate validation is ALWAYS enabled for HTTPS endpoints
// (using SMARTGYM_ROOT_CA_PEM if provided, or root_ca_certs.h CA bundle).
// Insecure TLS (setInsecure) is never used in simulation or production.

// Optional test-only device credentials passed via environment variables (never hardcoded!)
#ifndef SMARTGYM_SIM_DEVICE_ID
#define SMARTGYM_SIM_DEVICE_ID ""
#endif

#ifndef SMARTGYM_SIM_DEVICE_SECRET
#define SMARTGYM_SIM_DEVICE_SECRET ""
#endif

constexpr char SIM_FIRMWARE_VERSION[] = "0.4.0-esp32c3-wokwi-sim";

#endif // WOKWI_SIMULATION == 1

#endif // SMARTGYM_WOKWI_SIM_CONFIG_H
