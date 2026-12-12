const sensitiveEnvironmentVariable = /(PASSWORD|SECRET|TOKEN|PRIVATE_KEY|DATABASE_URL|API_KEY)/i;

function redact(value) {
  let text = String(value);
  const secrets = Object.entries(process.env)
    .filter(([name, secret]) => sensitiveEnvironmentVariable.test(name) && secret)
    .map(([, secret]) => secret)
    .sort((left, right) => right.length - left.length);

  for (const secret of secrets) {
    text = text.split(secret).join('[REDACTED]');
  }

  return text.replace(
    /((?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?):\/\/[^:/@\s]+:)[^@\s]+@/gi,
    '$1[REDACTED]@'
  );
}

function logDatabaseError(context, error) {
  const visited = new Set();

  function log(errorToLog, label) {
    if (errorToLog && typeof errorToLog === 'object') {
      if (visited.has(errorToLog)) return;
      visited.add(errorToLog);
    }

    console.error(`${context}${label ? ` (${label})` : ''}:`);

    if (!errorToLog || typeof errorToLog !== 'object') {
      console.error(`  message: ${redact(errorToLog ?? 'No error details were provided.')}`);
      return;
    }

    console.error(`  message: ${redact(errorToLog.message || 'No error message was provided.')}`);
    for (const field of ['code', 'detail', 'hint', 'stack']) {
      if (errorToLog[field] !== undefined && errorToLog[field] !== null) {
        console.error(`  ${field}: ${redact(errorToLog[field])}`);
      }
    }

    if (Array.isArray(errorToLog.errors)) {
      errorToLog.errors.forEach((nestedError, index) => {
        log(nestedError, `underlying error ${index + 1}`);
      });
    } else if (errorToLog.cause) {
      log(errorToLog.cause, 'cause');
    }
  }

  log(error);
}

module.exports = logDatabaseError;
