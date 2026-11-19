#ifndef SMARTGYM_HARDWARE_CONFIG_H
#define SMARTGYM_HARDWARE_CONFIG_H

#include <Arduino.h>

// ============================================================================
// SAFETY-CRITICAL VERIFICATION GATES
// DO NOT SET TO 1 UNTIL MOTOR DRIVER MODEL, VOLTAGE/CURRENT RATINGS,
// GPIO PINOUT, AND POSITION FEEDBACK HARDWARE ARE BENCH-VERIFIED.
// ============================================================================
#ifndef ACTUATOR_PINS_VERIFIED
#define ACTUATOR_PINS_VERIFIED 0
#endif

#ifndef MOTOR_DRIVER_VERIFIED
#define MOTOR_DRIVER_VERIFIED 0
#endif

#ifndef POSITION_SENSOR_VERIFIED
#define POSITION_SENSOR_VERIFIED 0
#endif

// Placeholder sentinel for unassigned GPIO pins (-1 refuses pinMode/digitalWrite)
constexpr int8_t UNASSIGNED_GPIO = -1;

// I2C Bus (MPU6050 + VL53L0X ToF) — To be verified against final PCB schematic
constexpr int8_t PIN_I2C_SDA = UNASSIGNED_GPIO;
constexpr int8_t PIN_I2C_SCL = UNASSIGNED_GPIO;

// Physical Normally-Closed (NC) Emergency Stop sense pin (interrupt capable)
// Wiring requirement: E-Stop MUST ALSO break motor driver VMOT power directly in hardware!
constexpr int8_t PIN_ESTOP_SENSE = UNASSIGNED_GPIO;

// Motor driver interface (N20 geared DC motor evaluation; driver model unverified)
constexpr int8_t PIN_MOTOR_IN1 = UNASSIGNED_GPIO;
constexpr int8_t PIN_MOTOR_IN2 = UNASSIGNED_GPIO;
constexpr int8_t PIN_MOTOR_PWM = UNASSIGNED_GPIO;
constexpr int8_t PIN_MOTOR_SLEEP = UNASSIGNED_GPIO;
constexpr int8_t PIN_MOTOR_CURRENT_SENSE = UNASSIGNED_GPIO;

// Selector-pin position feedback (Encoder / Hall-Effect / Limit switches under evaluation)
constexpr int8_t PIN_POS_ENC_A = UNASSIGNED_GPIO;
constexpr int8_t PIN_POS_ENC_B = UNASSIGNED_GPIO;
constexpr int8_t PIN_LIMIT_PIN_1 = UNASSIGNED_GPIO;
constexpr int8_t PIN_LIMIT_PIN_2 = UNASSIGNED_GPIO;
constexpr int8_t PIN_LIMIT_PIN_3 = UNASSIGNED_GPIO;
constexpr int8_t PIN_LIMIT_PIN_4 = UNASSIGNED_GPIO;

// Safety thresholds
constexpr uint32_t HEARTBEAT_INTERVAL_MS = 4000;
constexpr uint32_t TELEMETRY_INTERVAL_MS = 1000;
constexpr uint32_t COMMAND_POLL_INTERVAL_MS = 1000;
constexpr uint32_t MOTOR_ACTUATION_MAX_MS = 3500;
constexpr uint16_t MOTOR_OVERCURRENT_MA = 1800;
constexpr uint16_t TOF_REST_TOLERANCE_MM = 12;
constexpr float MPU_STILLNESS_THRESHOLD_G = 0.08f;

#endif // SMARTGYM_HARDWARE_CONFIG_H
