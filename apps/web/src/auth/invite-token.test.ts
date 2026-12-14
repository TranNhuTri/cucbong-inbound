import { describe, expect, it } from "vitest";
import { readInviteToken } from "./invite-token";

describe("readInviteToken", () => {
  it("reads the token after the #", () => {
    expect(readInviteToken("#abc_DEF-123")).toBe("abc_DEF-123");
  });

  it("returns null when there is no usable token", () => {
    for (const hash of ["", "#", "# ", "abc", "#a b", "#a/b", "#<script>", `#${"a".repeat(257)}`]) {
      expect(readInviteToken(hash)).toBeNull();
    }
  });
});
