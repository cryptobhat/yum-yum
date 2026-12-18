---
name: device-mockups
description: Wrap raw screen recordings and product screenshots in sleek HyperFrames HTML/CSS iPhone, Android, MacBook, and browser window frames.
---

# Device Mockups (Phone, Laptop & Browser Frames)

Use this skill to elevate raw screen recordings or app screenshots into polished product launch visuals inside HyperFrames.

## 1. Frame Templates
- **Mobile Phone (iPhone / Android):**
  - Rounded bezel (`border-radius: 44px`, `border: 10px solid #111`), subtle inner highlight (`box-shadow: inset 0 0 0 2px rgba(255,255,255,0.12)`), top Dynamic Island / pill notch, and soft ambient drop shadow (`0 30px 80px rgba(0,0,0,0.45)`).
- **Browser Window (SaaS / Web App):**
  - macOS-style top bar (`height: 36px`, `#1e1e22` or `#f3f4f6`) with 3 traffic-light dots + centered URL pill (`yourapp.com`), rounded corners (`16px`), crisp 1px border.
- **Laptop / Desktop:**
  - Sleek dark bezel frame with subtle glass sheen gradient overlay (`linear-gradient(135deg, rgba(255,255,255,0.08) 0%, transparent 45%)`).

## 2. Motion & Framing Rules
- **Subtle 3D Entrance:** Animate `perspective(1200px) rotateY(-8deg) rotateX(4deg)` → `rotateY(0) rotateX(0)` over `0.6s–0.9s` with `cubic-bezier(0.22, 1, 0.36, 1)`.
- **Focus Zoom:** When highlighting a button or feature, zoom `scale(1.25–1.6)` smoothly toward the target coordinates (combine with `oversized-cursor` and `screen-tutorial`).
- **Background Canvas:** Place the device over a subtle animated mesh/radial gradient or soft grid—never a flat harsh solid unless brand-mandated.
- **Aspect Fit:** Use `object-fit: cover` or exact recording dimensions inside the frame so there are zero black bars.
