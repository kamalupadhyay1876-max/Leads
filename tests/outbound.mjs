import assert from 'node:assert/strict'
import { isPublicIp, validatePublicHttpsUrl } from './.outbound.mjs'

for (const ip of ['127.0.0.1','10.0.0.1','172.16.0.1','192.168.1.2','169.254.169.254','100.64.0.1','0.0.0.0','224.0.0.1','198.18.0.1','203.0.113.4','192.0.1.4','::1','::','fc00::1','fd12::1','fe80::1','ff02::1','::ffff:127.0.0.1','2001:db8::1','2001:0db8::1','2001:0::1','2002:7f00:1::1','3fff::1']) {
  assert.equal(isPublicIp(ip), false, 'must block ' + ip)
}
for (const ip of ['1.1.1.1','8.8.8.8','2606:4700:4700::1111','2001:4860:4860::8888']) {
  assert.equal(isPublicIp(ip), true, 'must allow public ' + ip)
}
assert.equal(validatePublicHttpsUrl('https://hooks.slack.com/services/x', ['hooks.slack.com']).hostname, 'hooks.slack.com')
assert.throws(() => validatePublicHttpsUrl('http://example.com'), /HTTPS/)
assert.throws(() => validatePublicHttpsUrl('https://example.com:8443'), /port 443/)
assert.throws(() => validatePublicHttpsUrl('https://user:pass@example.com'), /embedded credentials/)
assert.throws(() => validatePublicHttpsUrl('https://localhost'), /public DNS hostname/)
assert.throws(() => validatePublicHttpsUrl('https://metadata.google.internal'), /public DNS hostname/)
assert.throws(() => validatePublicHttpsUrl('https://evil.example.com', ['hooks.slack.com']), /allowlist/)
console.log('PASS outbound HTTPS SSRF validation')
