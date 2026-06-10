# BConnect landing page

Static BConnect landing page designed to run on GitHub Pages or any static host.

## Page

The root `index.html` is the deployable landing page. It includes a PLC / Industrial Automation and ERP Audit use-case toggle, interactive product preview mockups, and integration logo grids.

## Local preview

```sh
python3 -m http.server 5173
```

Then open `http://localhost:5173`.

## Shared files

- `shared/bconnect.css` contains the base landing-page design system.
- `shared/bconnect.js` powers the hero canvas animation and scroll reveals.
- `shared/bconnect-mocks.css` and `shared/bconnect-mocks.js` power the in-page product preview interactions.

## GitHub Pages

1. Create a repository and push these files.
2. In GitHub, go to Settings -> Pages.
3. Set the source to the branch/folder that contains `index.html`.
4. Open the Pages URL and confirm the landing page loads directly.
