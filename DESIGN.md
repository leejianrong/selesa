# Design

A dressmaker's fitting room: cool mist and plum, quiet around the body. Tokens
live at the top of [src/page.css](src/page.css); components use the roles.

| Role | Light | For |
|---|---|---|
| `stage` | `#e6e4ee` | Behind the body |
| `surface`, `raised` | `#fbfaff`, `#efecf7` | Panel; quiet buttons |
| `on-surface`, `muted` | `#241c33`, `#5d5570` | Text |
| `primary` | `#5b2a6e` | Main action, focus, tape marks |
| `tape` | `#f4c94a` | The tape measure only |
| `garment` | `#7b6b99` | The painted top and shorts |

Dark mode overrides roles, not components.

- **Type:** Bricolage Grotesque for the name, headings and the size; Figtree for
  everything else. Both are served by the app itself.
- **Signature:** the size as a garment label over a tape measure marking the
  model's underbust and bust. It is the one place for tailor's yellow.
- **Shape:** radius 6 (fields), 14 (panels), full (buttons).
