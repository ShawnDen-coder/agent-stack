---
name: implement
description: Implement a focused code change while preserving existing behavior and project boundaries.
---

# Implement

Read the relevant implementation and tests before editing. For a bug, establish a reproduction or a failing boundary check when practical. Make the smallest coherent change that satisfies the accepted scope, preserves user work, and follows the repository's architecture.

Exercise meaningful edge cases and failure paths. Keep unrelated changes out of the patch and avoid claiming behavior that has not been implemented.

When implementation reveals an assumption was wrong, recheck the goal and existing consumers. Adjust the smallest coherent boundary; preserve public capabilities and user data instead of weakening requirements to make a check pass. Continue with reversible routine choices; surface a decision when it changes the agreed scope or needs authorization.
