import pino, { type LoggerOptions } from 'pino';
import { env } from '../config';

const options: LoggerOptions = {
  level: env.LOG_LEVEL,
  base: { service: 'estatehub-api' },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      '*.password',
      '*.currentPassword',
      '*.newPassword',
      '*.refreshToken',
      '*.token',
    ],
    censor: '[redacted]',
  },
};

if (env.NODE_ENV === 'development') {
  options.transport = {
    target: 'pino-pretty',
    options: { colorize: true, translateTime: 'HH:MM:ss.l', ignore: 'pid,hostname,service' },
  };
}

export const logger = pino(options);
export type Logger = typeof logger;
