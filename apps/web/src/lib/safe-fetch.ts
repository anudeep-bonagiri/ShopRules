import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

// People paste any listing URL and the server fetches it, so a pasted address must
// never reach this machine, the private network or a cloud metadata service.

const blocked = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) blocked.addSubnet(net, bits, "ipv4");
for (const [net, bits] of [
  ["::", 128], ["::1", 128], ["64:ff9b::", 96], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8],
] as const) blocked.addSubnet(net, bits, "ipv6");

export function isPublicAddress(ip: string): boolean {
  const family = isIP(ip);
  if (family === 4) return !blocked.check(ip, "ipv4");
  // BlockList also matches IPv4-mapped IPv6 (::ffff:10.0.0.1) against the IPv4 rules.
  if (family === 6) return !blocked.check(ip, "ipv6");
  return false;
}

export async function assertPublicUrl(raw: string | URL): Promise<URL> {
  const url = new URL(raw);
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("Only web addresses can be fetched.");
  if (url.username || url.password) throw new Error("Addresses with a login are not fetched.");
  if (url.port && url.port !== "80" && url.port !== "443") throw new Error("Only standard web ports are fetched.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const ips = isIP(host) ? [host] : (await lookup(host, { all: true })).map((a) => a.address);
  if (!ips.length || !ips.every(isPublicAddress)) throw new Error("That address is not on the public internet.");
  return url;
}

/** fetch() for addresses people paste in. Every redirect is checked like the first address. */
export async function fetchPublic(raw: string, init: RequestInit = {}, maxRedirects = 3): Promise<Response> {
  let url = await assertPublicUrl(raw);
  for (let hop = 0; ; hop++) {
    const res = await fetch(url, { ...init, redirect: "manual" });
    const next = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
    if (!next) return res;
    if (hop >= maxRedirects) throw new Error("Too many redirects.");
    url = await assertPublicUrl(new URL(next, url));
  }
}
