import assert from "node:assert/strict";
import { test } from "node:test";
import { isJpeg } from "../../lib/image.ts";
import { initials } from "./photo.ts";

test("initials handles one name, many names and none", () => {
  assert.equal(initials("Ana Maria Cruz"), "AC");
  assert.equal(initials("  ñino "), "Ñ");
  assert.equal(initials(""), "");
});

test("isJpeg checks the bytes, not the file name", () => {
  assert.equal(isJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), true);
  assert.equal(isJpeg(new TextEncoder().encode("<svg onload=alert(1)>")), false);
  assert.equal(isJpeg(new Uint8Array()), false);
});
