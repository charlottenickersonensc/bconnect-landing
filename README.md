# BConnect landing page experiment

Static landing page set for four BConnect positioning variants. It is designed to run on GitHub Pages or any static host.

## Variants

- `A` understand: `variants/understand.html`
- `B` knowledge: `variants/knowledge.html`
- `C` AI-ready: `variants/ai-ready.html`
- `D` savings: `variants/savings.html`

The root `index.html` assigns visitors evenly across the four variants, stores the assignment in `localStorage`, and redirects to the assigned page. Use `?variant=a`, `?variant=b`, `?variant=c`, or `?variant=d` to force a variant. Use `?reset_ab=1` to clear the stored assignment.

## Local preview

```sh
python3 -m http.server 5173
```

Then open `http://localhost:5173`.

## Experiment tracking

`shared/ab-test.js` emits:

- `variant_view`
- `section_view`
- `cta_click`
- `variant_switch`

Events are sent to any analytics already present on the page:

- `window.dataLayer` for GA4 / Google Tag Manager
- `window.plausible(...)`
- `window.posthog.capture(...)`
- a custom endpoint set with `window.BCONNECT_ANALYTICS_ENDPOINT` or `<meta name="bconnect:analytics-endpoint" content="https://...">`

Without an analytics provider, assignment still works locally, but no results are collected.

## GitHub Pages

1. Create a repository and push these files.
2. In GitHub, go to Settings -> Pages.
3. Set the source to the branch/folder that contains `index.html`.
4. Open the Pages URL and confirm it redirects to one of the four variants.

This folder was not a Git repository when implemented, so no branch was changed.
