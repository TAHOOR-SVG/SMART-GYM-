#include "ErrorLogger.h"

void ErrorLoggerModule::log(
  LogSeverity severity,
  const char* code,
  const char* module,
  const char* message
) {
  if (_count >= MAX_QUEUE) {
    for (size_t i = 1; i < MAX_QUEUE; ++i) {
      _queue[i - 1] = _queue[i];
    }
    _count = MAX_QUEUE - 1;
  }

  _queue[_count] = FirmwareErrorRecord{
    millis(),
    severity,
    String(code ? code : "UNKNOWN"),
    String(module ? module : "Firmware"),
    String(message ? message : ""),
    false
  };
  _count += 1;

  Serial.printf("[%s][%s][%s] %s\n",
    severityToString(severity),
    module ? module : "Firmware",
    code ? code : "UNKNOWN",
    message ? message : ""
  );
}

bool ErrorLoggerModule::peekNextUnreported(FirmwareErrorRecord& outRecord) const {
  for (size_t i = 0; i < _count; ++i) {
    if (!_queue[i].reportedToServer) {
      outRecord = _queue[i];
      return true;
    }
  }
  return false;
}

void ErrorLoggerModule::markOldestReported() {
  for (size_t i = 0; i < _count; ++i) {
    if (!_queue[i].reportedToServer) {
      _queue[i].reportedToServer = true;
      return;
    }
  }
}

const char* ErrorLoggerModule::severityToString(LogSeverity s) const {
  switch (s) {
    case LogSeverity::CRITICAL:
      return "CRITICAL";
    case LogSeverity::ERROR:
      return "ERROR";
    default:
      return "WARN";
  }
}
