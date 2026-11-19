#ifndef SMARTGYM_ERROR_LOGGER_H
#define SMARTGYM_ERROR_LOGGER_H

#include <Arduino.h>

enum class LogSeverity : uint8_t {
  WARN = 0,
  ERROR = 1,
  CRITICAL = 2
};

struct FirmwareErrorRecord {
  uint32_t uptimeMs;
  LogSeverity severity;
  String code;
  String module;
  String message;
  bool reportedToServer;
};

class ErrorLoggerModule {
public:
  void log(LogSeverity severity, const char* code, const char* module, const char* message);
  bool peekNextUnreported(FirmwareErrorRecord& outRecord) const;
  void markOldestReported();
  const char* severityToString(LogSeverity s) const;

private:
  static constexpr size_t MAX_QUEUE = 16;
  FirmwareErrorRecord _queue[MAX_QUEUE];
  size_t _count = 0;
};

#endif
