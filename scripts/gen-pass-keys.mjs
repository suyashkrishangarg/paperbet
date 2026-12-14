// Generates the ECDSA P-256 key pair that signs Pro pass tokens.
//   node scripts/gen-pass-keys.mjs
// Put PASS_SIGNING_KEY in Cloudflare as a *secret*; put VITE_PASS_PUBLIC_KEY in your build env vars.
const { privateKey, publicKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const priv = await crypto.subtle.exportKey('jwk', privateKey);
const pub = await crypto.subtle.exportKey('jwk', publicKey);
console.log('PASS_SIGNING_KEY (secret, server only):');
console.log(JSON.stringify(priv));
console.log('\nVITE_PASS_PUBLIC_KEY (public, build env):');
console.log(JSON.stringify(pub));
