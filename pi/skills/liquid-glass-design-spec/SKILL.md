---
name: liquid-glass-design-spec
description: Use when designing or implementing native Liquid Glass UI on macOS 26+ with SwiftUI, including clear glass, the dark feathered gradient, glass controls, and accessibility fallbacks. Follows Duoasa/Liquid-Glass-Design-Spec.
---

# Liquid Glass Design Spec

Bundled from https://github.com/Duoasa/Liquid-Glass-Design-Spec (MIT License, Copyright (c) 2026 Duoasa).

This skill tells you how to read the specification. The specification files in `references/` relative to this `SKILL.md` directory are the source of truth. Do not treat the summary rules below as a replacement for them.

## Read in this order (from this skill directory)

1. `references/tokens.json` — converged token values (also documented in `references/tokens.md`)
2. `references/liquid-glass.md` — native Liquid Glass optical layers, fallbacks, and macOS implementation guide
3. `references/components.md` — glass buttons, status capsules, inset cards, hairlines, inputs, floating shells
4. `references/surfaces.md` — surface assemblies (notch/island, aurora popover, onboarding, settings, DMG window)

## Constraints

- Use only converged tokens from `references/tokens.json`. Do not invent radii, control heights, or semantic colors.
- Implementation is macOS native SwiftUI Liquid Glass (`.glassEffect`), with AppKit for transparent windows.
- Do not treat the web appendix in `references/liquid-glass.md` as an implementation path.
- The base material is clear glass: `.glassEffect(.clear, in: shape)`. Do not replace it with frosted glass.
- Pass only native shapes into `.glassEffect`: `RoundedRectangle(cornerRadius:, style: .continuous)`, `Capsule`, or `Circle`.
- The dark feathered gradient sits on top of the clear glass. Start blackness, bottom tint, anchor length, feather length, and curve steepness are adjustable. Do not hardcode one example curve.
- Wrap adjacent glass controls in `GlassEffectContainer`.
- Do not stack glass on glass. Reading areas use a single-layer dark inset card.
- Implement the four fallbacks in `references/liquid-glass.md`: native glass on macOS 26+, material on macOS 14–15, solid fill when transparency is reduced, and no scale animation when motion is reduced.
