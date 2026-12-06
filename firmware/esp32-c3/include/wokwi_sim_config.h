#ifndef SMARTGYM_WOKWI_SIM_CONFIG_H
#define SMARTGYM_WOKWI_SIM_CONFIG_H

#if WOKWI_SIMULATION == 1

// Configurable SmartGym backend HTTPS URL for Wokwi simulation.
// Override at build time with:
//   export SMARTGYM_SERVER_URL="https://your-smartgym-instance.run.app"
// or at runtime via Serial command:
//   URL https://your-smartgym-instance.run.app
#ifndef SMARTGYM_DEFAULT_SIM_SERVER_URL
#define SMARTGYM_DEFAULT_SIM_SERVER_URL "https://ais-dev-g43moqzrhlpn2mcmj7aeim-571213881980.asia-east1.run.app"
#endif

// Wokwi simulator TLS mode:
// Production (WOKWI_SIMULATION == 0) never uses insecure TLS.
// Inside Wokwi simulation only, if no custom Root CA PEM is supplied, TLS can accept
// the target HTTPS endpoint for test telemetry while preserving HMAC-SHA256 device auth.
#ifndef SMARTGYM_TLS_INSECURE
#define SMARTGYM_TLS_INSECURE 1
#endif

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
