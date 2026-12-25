export function mobileAuth(env) {
  if (env.MOBILE_AUTH_ENABLED !== '1') return null
  const {MOBILE_AUTH_URL: url, MOBILE_AUTH_KEY: key, MOBILE_AUTH_PROVIDERS: names = ''} = env
  const providers = [...new Set(names.split(',').filter(Boolean))]
  if (!url || !/^https:\/\/[a-z0-9.-]+$/.test(url) || new URL(url).origin !== url ||
      !key || !/^sb_publishable_[\w-]+$/.test(key) ||
      providers.some(name => !['google', 'github'].includes(name))) {
    throw Error('Check the mobile Auth origin, publishable key and providers.')
  }
  return {url, key, providers}
}
