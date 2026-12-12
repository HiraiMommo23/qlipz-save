const { fetchFromTikwm } = require('./tikwm');

const providers = [
  { name: 'tikwm', fetch: fetchFromTikwm }
];

/**
 * Queries configured providers in order until one succeeds or returns a definitive 404.
 */
async function fetchTikTokMedia(tiktokUrl) {
  let lastError = null;

  for (const provider of providers) {
    try {
      const result = await provider.fetch(tiktokUrl);
      if (result.ok || result.status === 404) {
        return result;
      }
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error('All providers failed');
}

module.exports = {
  fetchTikTokMedia
};
