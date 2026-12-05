---
name: implement
description: Implement a focused code change while preserving existing behavior and project boundaries.
---

# Implement

Read the relevant implementation and tests before editing. For a bug, establish a reproduction or a failing boundary check when practical. Make the smallest coherent change that satisfies the accepted scope, preserves user work, and follows the repository's architecture.

Exercise meaningful edge cases and failure paths. Keep unrelated changes out of the patch and avoid claiming behavior that has not been implemented.

For an adopted model or proof, keep its assumptions aligned with the changed code. Turn a reachable TLC counterexample into an implementation regression with explicit control of event order. When fixing a UI regression, reproduce it through the project's existing user-flow test before applying the fix where practical. See [verification paths](../verify/references/verification-paths.md) for Lean and e2e project entry points.

When implementation reveals an assumption was wrong, recheck the goal and existing consumers. Adjust the smallest coherent boundary; preserve public capabilities and user data instead of weakening requirements to make a check pass. Continue with reversible routine choices; surface a decision when it changes the agreed scope or needs authorization.
