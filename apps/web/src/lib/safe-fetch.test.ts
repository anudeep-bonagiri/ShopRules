import assert from "node:assert/strict";
import { test } from "node:test";
import { assertPublicUrl, fetchPublic, isPublicAddress } from "./safe-fetch.ts";

test("private, loopback, link-local and mapped addresses are not public", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:10.0.0.1", "not-an-ip"]) {
    assert.equal(isPublicAddress(ip), false, ip);
  }
  for (const ip of ["8.8.8.8", "172.32.0.1", "2606:4700::1111"]) assert.equal(isPublicAddress(ip), true, ip);
});

test("pasted addresses that point inside are refused, however they are written", async () => {
  for (const url of [
    "http://169.254.169.254/products/x",
    "http://2130706433/products/x",
    "http://0x7f.1/products/x",
    "http://[::1]/products/x",
    "http://8.8.8.8:8080/products/x",
    "http://user:pw@8.8.8.8/products/x",
    "file:///etc/hosts",
  ]) {
    await assert.rejects(assertPublicUrl(url), Error, url);
  }
  assert.equal((await assertPublicUrl("https://8.8.8.8/products/x")).hostname, "8.8.8.8");
});

test("a redirect to an inside address is refused", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 302, headers: { location: "http://169.254.169.254/latest" } }));
  await assert.rejects(fetchPublic("https://8.8.8.8/products/x"), /public internet/);
});
