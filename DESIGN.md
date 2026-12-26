---
version: alpha
name: DevAtlas
description: Cross-role project memory and engineering intelligence workspace built around warm paper surfaces, crisp ink contrast, EB Garamond 400 editorial display titles, Figtree 400-700 functional UI typography, and restrained terracotta cues.
colors:
  brand-orange: "#FF6039"
  brand-orange-hover: "#E54D26"
  brand-orange-text: "#C2410C"
  brand-orange-subtle: "#FFF0EC"
  brand-orange-border: "#FFD6CC"
  brand-dark: "#161616"
  brand-dark-surface: "#1F1F1F"
  brand-dark-border: "#2E2E2E"
  bg-page: "#FAF7F2"
  bg-card: "#FFFFFF"
  text-primary: "#18181b"
  text-secondary: "#3f3f46"
  text-muted: "#52525b"
  border-subtle: "#EBE5DC"
  border-card: "#E4DDD2"
typography:
  display:
    fontFamily: EB Garamond
    fontSize: "48px"
    lineHeight: 1.08
    fontWeight: 400
    letterSpacing: "-0.02em"
  section:
    fontFamily: EB Garamond
    fontSize: "32px"
    lineHeight: 1.18
    fontWeight: 400
    letterSpacing: "-0.03em"
  sans:
    fontFamily: Figtree
    fontSize: "16px"
    lineHeight: 1.3
    fontWeight: 400
  caption:
    fontFamily: Figtree
    fontSize: "14px"
    lineHeight: 1.3
    fontWeight: 400
  label:
    fontFamily: Figtree
    fontSize: "14px"
    lineHeight: 1.15
    fontWeight: 500
    letterSpacing: "0.03em"
  mono:
    fontFamily: ui-monospace
    fontSize: "13px"
    lineHeight: 1.4
    fontWeight: 500
---

## Overview

DevAtlas is a single-workspace, role-lensed project memory and engineering intelligence web application. Its typography pairs regular-weight EB Garamond (`fontWeight: 400` strictly) for editorial page titles, major sections, and featured action panels with Figtree (`400`, `500`, `600`, `700`) for all navigation, controls, metadata, tables, and body prose on warm `#FAF7F2` paper and `#FFFFFF` cards.

## Colors

Warm cream paper reduces eye strain while hairline borders organize complex workflows without shadow noise. Reserve terracotta for primary actions, focus outlines (`ring-2`), active tabs, and critical status markers. Maintain WCAG AA readability across normal and small labels by using `#52525b` (`text-muted`, avoiding low-contrast fog greys), `#3f3f46` (`text-secondary`), and `#18181b` (`text-primary`), and pair `brand-orange` fills with `#161616` dark label ink.

## Typography

- **EB Garamond (`400` regular only):** Used via `.type-page-title` (`clamp(2rem, 1.4rem + 2.2vw, 3rem)`), `.type-section-title`, `.type-editorial-card-title` (`26px–32px`), and marketing `.type-heading-lg` / `.type-display` (never 120px inside dashboards, never bold, never in sidebar/top nav/tables/buttons).
- **Figtree (`400`–`700`):** Used for all body (`16px` / `14px` caption), introductory prose (`20px`), functional card headings (`Figtree 600`), navigation (`Figtree 600`, `14px–16px`), labels (`Figtree 500`), buttons (`Figtree 600`), and forms.
- **Technical Identifiers & Code:** Use `.font-mono` (`ui-monospace` fallback) strictly for genuine code snippets and technical identifiers with `tabular-nums`.

## Layout

The shell pairs a sticky rounded top header with a role-derived collapsible left sidebar and `max-w-7xl` view container using `minmax(0, 1fr)` grid tracks and `overflow-x: clip` on `html, body` across 1440px, 1280px, 1024px, 768px, 390px, and 360px viewports.

## Components

- **Role Homes & `NeedsAttentionCard`:** Prominent `.type-editorial-card-title` (EB Garamond 400) heading paired with Figtree 400/600 queue items and subordinate inline vector illustrations.
- **Meeting Intelligence, Knowledge Graph & Incident Intelligence:** `.type-page-title` EB Garamond 400 headings with Figtree 400–600 scannable tabs, speaker contributions, timelines, and tables.

## Do's and Don'ts

- **Do** enforce `font-weight: 400` and `font-synthesis-weight: none` on all EB Garamond headings, and keep muted text at `#52525b` or darker on light backgrounds.
- **Don't** put EB Garamond in sidebars, top tabs, buttons, or tables, or invent component-local ad-hoc font families/scales.
