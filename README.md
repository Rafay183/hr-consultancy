# Clarity HR Consulting — website

A static, SEO-ready website for an independent HR consultancy, hosted on GitHub Pages.

- **Live site:** https://rafay183.github.io/hr-consultancy/
- **Pages:** Home, Services, 6 service landing pages, How We Work, Why Choose Us, About, Get a Quote, Contact, FAQ, Privacy Policy, Terms
- **Inquiry system:** the form posts to a Google Apps Script web app, which stores leads in Google Sheets and sends emails. Setup is in [`backend/SETUP.md`](backend/SETUP.md).
- **SEO:** each page has a unique title and meta description, one H1, a canonical URL, Open Graph tags and JSON-LD structured data (Organization, Service, FAQ, Breadcrumb). The site also has `sitemap.xml` and `robots.txt`.

## Editing

The generator source is kept outside this repo. Content lives in `content.py` and layout in `build.py`. Run `python3 build.py <output>` to regenerate the HTML.

## Before relying on the site

- Replace the working name "Clarity HR Consulting" with the real business name.
- Add the consultant profile on the About page.
- Add your email and WhatsApp number.
- Connect the form endpoint.
- Add your GA4 ID and Search Console verification.
- Have the Privacy Policy and Terms reviewed.
