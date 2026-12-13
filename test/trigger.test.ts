import { describe, expect, it } from "vitest";
import { decideCommandTrigger, isAllowedOwner, type CommandContext } from "../src/trigger.js";

const CONFIG = {
  command: "/review",
  maintainerAssociations: ["OWNER", "MEMBER", "COLLABORATOR"],
  allowAuthor: true,
};

function ctx(overrides: Partial<CommandContext>): CommandContext {
  return {
    commentBody: "/review",
    commenterLogin: "alice",
    commenterAssociation: "CONTRIBUTOR",
    commenterIsBot: false,
    prAuthorLogin: "alice",
    ...overrides,
  };
}

describe("decideCommandTrigger", () => {
  it("lets a maintainer force a review on any pull request", () => {
    const decision = decideCommandTrigger(
      ctx({ commenterLogin: "maint", commenterAssociation: "MEMBER", prAuthorLogin: "alice" }),
      CONFIG,
    );
    expect(decision).toEqual({
      run: true,
      actor: "maintainer",
      options: { skipDraft: false, skipIfReviewed: false },
    });
  });

  it("lets the pull request author request one review per commit", () => {
    for (const association of ["CONTRIBUTOR", "FIRST_TIME_CONTRIBUTOR", "NONE"]) {
      const decision = decideCommandTrigger(ctx({ commenterAssociation: association }), CONFIG);
      expect(decision).toEqual({
        run: true,
        actor: "author",
        options: { skipDraft: false, skipIfReviewed: true },
      });
    }
  });

  it("ignores a non-maintainer author when author reviews are disabled", () => {
    const decision = decideCommandTrigger(ctx({}), { ...CONFIG, allowAuthor: false });
    expect(decision).toEqual({ run: false });
  });

  it("still lets maintainers review when author reviews are disabled", () => {
    for (const association of ["OWNER", "COLLABORATOR"]) {
      const decision = decideCommandTrigger(ctx({ commenterAssociation: association }), {
        ...CONFIG,
        allowAuthor: false,
      });
      expect(decision).toMatchObject({ run: true, actor: "maintainer" });
    }
  });

  it("ignores non-maintainers commenting on someone else's pull request", () => {
    const decision = decideCommandTrigger(
      ctx({ commenterLogin: "mallory", prAuthorLogin: "alice" }),
      CONFIG,
    );
    expect(decision).toEqual({ run: false });
  });

  it("ignores bots even when they are maintainers or the author", () => {
    const decision = decideCommandTrigger(
      ctx({ commenterIsBot: true, commenterAssociation: "MEMBER" }),
      CONFIG,
    );
    expect(decision).toEqual({ run: false });
  });

  it("requires the comment to be exactly the command", () => {
    expect(decideCommandTrigger(ctx({ commentBody: "  /review\n" }), CONFIG).run).toBe(true);
    expect(decideCommandTrigger(ctx({ commentBody: "please /review" }), CONFIG).run).toBe(false);
    expect(decideCommandTrigger(ctx({ commentBody: "/reviewed" }), CONFIG).run).toBe(false);
  });

  it("does not match an empty author login against an empty commenter login", () => {
    // ユーザーが削除済み(ghost)で双方のloginが取れないケースを本人扱いしない
    const decision = decideCommandTrigger(ctx({ commenterLogin: "", prAuthorLogin: "" }), CONFIG);
    expect(decision).toEqual({ run: false });
  });
});

describe("isAllowedOwner", () => {
  it("allows every owner when the list is empty", () => {
    expect(isAllowedOwner("anyone", [])).toBe(true);
  });

  it("allows only listed owners, ignoring case", () => {
    const list = ["Elythia-Network", "shiroha-a"];
    expect(isAllowedOwner("shiroha-a", list)).toBe(true);
    expect(isAllowedOwner("elythia-network", list)).toBe(true);
    expect(isAllowedOwner("SHIROHA-A", list)).toBe(true);
    expect(isAllowedOwner("stranger", list)).toBe(false);
    expect(isAllowedOwner("shiroha", list)).toBe(false);
    expect(isAllowedOwner("shiroha-a-evil", list)).toBe(false);
  });
});
