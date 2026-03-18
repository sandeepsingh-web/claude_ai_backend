export default () => ({
  port: parseInt(process.env.PORT, 10) || 3001,
  nodeEnv: process.env.NODE_ENV || 'development',

  anthropic: {
    apiKey: process.env.ANTHROPIC_API_KEY || '',
    apiUrl: 'https://api.anthropic.com/v1/messages',
    version: '2023-06-01',
    defaultModel: 'claude-sonnet-4-5',
    maxTokens: 2048,
    allowedModels: [
      'claude-opus-4-5',
      'claude-sonnet-4-5',
      'claude-haiku-4-5-20251001',
    ],
  },

  cors: {
    origins: (process.env.ALLOWED_ORIGINS || 'http://localhost:3000').split(',').map(s => s.trim()),
  },

  throttle: {
    limit: parseInt(process.env.THROTTLE_LIMIT, 10) || 60,
    ttl: parseInt(process.env.THROTTLE_TTL, 10) || 60000,
  },
});
