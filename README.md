# Solarium: ₹0 Home Solar Order Page

A single-page Next.js (App Router) site for Solarium's **2.18 kW home solar at ₹0 effective cost** offer under PM Surya Ghar.

Built from the client's `Solarium ₹0 Solar Order Page.html` content brief, redesigned as a production-ready Next.js page.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000.

```bash
npm run build
npm start
```

## Project structure

```
app/
  layout.tsx                  Fonts, metadata, global shell
  page.tsx                    Offer page (/) + FAQ structured data
  globals.css                 Tailwind and the design system's stylesheets
  styles/
    tokens_v2.css             Design tokens (copy of the design system, never edited)
    tailwind_theme_v2.css     Tailwind mapping of the tokens (copy, never edited)
    solarium.css              Design system stylesheet (copy, never edited)
    site.css                  The site's own rules, tokens only
    motion.css                All motion: the hero's sunrise, rise into view, scroll and touch
  lib/
    content.ts                All copy, contact details, FAQs
    language.tsx              English and Gujarati switch (Gujarati only with NEXT_PUBLIC_GUJARATI_ENABLED=true)
    quotation.ts              Quotation prices, options and calculation
    quotationPdf.ts           Quotation PDF, browser side (fonts, logo, QR, structure pictures, a canvas per page, PDF)
    payment.ts                Solarium's payment QR and bank details, shown on the quotation PDF
    quotationBom.ts           The table of the PDF's page 2: what the 2.18 kW system includes, by floor
    structurePictures.ts      The structure pictures, QR and video link of the PDF's page 2, by structure height
    pdf/
      pdfTheme.ts             PDF colours, type and sizes, copied from the tokens
      pdfParts.ts             Document parts of the PDF
      quotation218.ts         What the 2.18 kW quotation contains, page by page
    leadClient.ts             Sends the forms to the site's server routes
    partners.ts               A partner's mark (logo, campaign headline, line), by the campaign source of its link
    legal.ts                  Privacy policy and terms of service text
  components/
    ui/                       Design system parts (Button, Field, Sheet, FileUpload, ...)
    quotation/                Quotation bar, sheet and their shared state; QuotationBreakdown is the price
                              blocks and payment modes, shown by the sheet and by the order page
    legal/                    Layout of the privacy policy and terms pages
    Motion.tsx                Motion controller: marks parts as they come into view (see docs/motion.md)
    Header.tsx                Header + phone menu
    BookButton.tsx            "Book at ₹0*" button (opens the light bill page)
    OrderButton.tsx           "Create your order" button (opens the order page)
    CampaignMemory.tsx        Notes the campaign tags of the link a visit starts with
    Hero.tsx                  Hero with the sun, the price and the quotation bar
    StatsBand.tsx
    ComponentExplorer.tsx     What you get: the ten components
    LogoWall.tsx              Institutional clients
    SixRays.tsx               The 6S
    RisingSteps.tsx           After you book
    Reviews.tsx
    FaqSection.tsx
    ClosingCta.tsx
    Footer.tsx
    PhoneDock.tsx             Price and action bar on phones
    TestModeBar.tsx           Shown in test mode (?test=1)
  order/                      Order page (/order): the quotation and the order form on one page.
                              The old address /book leads to it (next.config.ts)
  submit-light-bill/          Light bill page (/submit-light-bill)
  privacy/page.tsx            Privacy policy (/privacy)
  terms/page.tsx              Terms of service (/terms)
  api/quote/route.ts          Quotation endpoint (sends the quotation to the Solarium CRM)
  api/order/route.ts          Order endpoint (sends the order, with its quote number and documents, to the Solarium CRM)
  api/light-bill/route.ts     Light bill endpoint (sends the phone, the PIN code, the bill and the referral number to the Solarium CRM)
  api/order/upload-links/     One-time upload links for the documents of the order page and the light bill page
  api/_lib/                   Request checks and the CRM call, shared by the endpoints
public/
  images/                     Hero / product imagery, the payment QR, the link preview picture (share-card.jpg),
                              the structure pictures of the quotation PDF (structure/)
  clients/                    Client marks for the logo wall
scripts/
  solarium_check.mjs          Design rule checker (npm run check:design)
  check_pdf_theme.mjs         Checks the PDF's colours against the tokens (part of check:design)
docs/
  design_rules_v2.md          The design rules
  quotation_pdf.md            How the quotation PDF is built from its parts
  motion.md                   How the site moves, and how to make a new part move
```

Institution names are rendered as text pills rather than client logos: the supplied logo files were too small to use legibly on a single page.

## Before launch: please confirm

These values came from the client brief or the existing Solarium site. Anything marked **TODO** needs sign-off:

1. **Pricing** (`app/lib/content.ts` → `PRICING`)
   - System value ₹1,00,000
   - Central subsidy ₹63,240
   - Gujarat state subsidy ₹36,760
   - Effective cost ₹0
   - Multi-floor / elevated structure charges (currently `0` = "quoted after survey")
2. **Timelines**: survey and installation windows are intentionally non-committal ("we call to schedule", "after your approval"). Add real SLAs if the client wants them.
3. **Insurance**: insurer name, perils covered and claim process are referenced but not published. Add the policy document link if available.
4. **Ranking claim**: the footer retains `[SOURCE AND DATE]` for the “#1 in Gujarat” claim. Replace or remove it.
5. **Legal**: the footer links Privacy to `https://solariumenergy.in/privacy-policy/` and Disclaimer to the on-page disclaimer note. The main site has no Terms page, so no Terms link is included. Add CIN and registered address if the client wants them in the footer.
6. **Phone / WhatsApp**: uses the existing toll-free number `80030 80020` (`+91 80030 80020` for WhatsApp). Confirm WhatsApp is enabled on this number, or update `site.whatsappNumber`.
7. **Order handling**: the quotation card, the order page and the light bill page send each lead to the Solarium CRM through the site's server routes (`/api/quote`, `/api/order/upload-links`, `/api/order`, `/api/light-bill`). The site keeps no copy.
   - Documents upload from the browser straight into the CRM's storage through one-time links.
   - Environment variables: `CRM_INTAKE_URL` and `CRM_INTAKE_KEY` (server only), `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (browser).
   - Without the two CRM variables, development skips the call and production shows the visitor an error instead of a confirmation.
8. **Visit signal**: every page tells the CRM that it is open, once when it opens and then every minute while it is in view, so the CRM can count visits by campaign (`app/lib/visitSignal.ts`, sent by `app/components/VisitSignal.tsx` in the layout).
   - It goes from the browser straight to the CRM's `lead_intake` on `NEXT_PUBLIC_SUPABASE_URL`, with no key: the CRM takes it by the page's origin. Without that variable nothing is sent.
   - It carries a random visit number, the path, the campaign tags of the link the visit started with, the referring website's host and "phone" or "computer". Nothing personal and nothing typed. The visit number and the tags are kept in sessionStorage for the open tab; a link with other campaign tags starts a new visit. A visit that starts with `?test=1` sends nothing.
   - The privacy policy (section 3) describes it.

## Notes

- Uploads on the order page and the light bill page: photos (JPG, PNG, WebP, and also HEIC, HEIF, GIF, TIFF, BMP and AVIF when one is chosen) and PDFs up to 10 MB each.
- The order page (`/order`) shows the quotation for the chosen category, floor, structure height and DISCOM, and requires a DISCOM, a payment mode, name, 10-digit mobile, PIN code, city or village name and two documents (the light bill, and the cancelled cheque or passbook) before it submits. The email address, the referral and the other five documents (Aadhaar front and back, PAN card, house photo, roof photo) are optional; the five documents carry no star and are not called optional on the page.
  - It follows Solarium's own order form. Every label, note and message stands in English and Gujarati together, whatever the site's language: the English words, and the Gujarati words in a line of their own under them (`Bi` and the `W` table in `app/order/OrderForm.tsx`, `.bi-gu` in `app/styles/site.css`). The price blocks stay in English, as in the PDF.
  - The floor is chosen from four pictures named by the number of floors ("1 floor" to "4 floors"). The first is the quotation's G+1 and the fourth its G+4: the quotation, the PDF and the CRM keep those names.
  - The city or village name goes to the CRM as the customer's `address`, the email address as `email`. No `city` is sent: the CRM reads `city` as the district and takes it, with the state, from the PIN code.
  - On submit it sends the quotation first (`/api/quote`) and takes the quote number from the CRM's answer, uploads the documents, makes the order's PDF (the quotation with "Documents received" ticked) and uploads it too, then sends the order with that quote number (`/api/order`). So every order names the quotation it was placed on.
  - It asks no loan question: a loan payment mode goes as "Yes", paying without a loan as "No".
  - A file that cannot be uploaded does not stop the order: the visitor is told which one to send on WhatsApp.
  - Campaigns are made in Solarium's CRM. On `/order?utm_source=<code>` the page asks the CRM for the campaign (`GET <NEXT_PUBLIC_SUPABASE_URL>/functions/v1/lead_intake?action=campaign&code=<code>`, no key, 2 seconds at most; `app/lib/campaign.ts`). Its answer sets the form within a fixed set: each document required, optional (no star, never called optional) or hidden, the light bill never hidden; the email address hidden, optional or required; the city or village required or optional; the referral hidden or optional; up to three questions of the campaign (text, yes or no, or a choice), answered in the visitor's details and sent as `order.campaign_answers` (`{key, value}`, only those answered). A code the CRM does not know, a paused campaign, an error or no answer in time give the site's own page.
  - The campaign's mark shows only on a page whose address carries its code: its logo, its headline and its line ("In collaboration with ...") at the top of the order page, and its logo and the English headline in the head of page 1 of the quotation and order PDFs made on that page. It comes from the CRM's answer once that has a headline; until then, and while the CRM cannot be reached, from a partner the site knows (`app/lib/partners.ts`, the logo in `public/images/partners`). A logo from the CRM's storage is drawn on the PDF's canvas with CORS. The same visitor on a page without the campaign's link sees the site's own page; the leads still carry the source the visit started with.
  - At its end, before the button, the order page asks for an optional referral: a name (`referral.name`) and a number, sent as `referral.code` and, when it is a mobile number, also as `referral.phone`. `?ref=` in the link fills the number in. Where a campaign leaves the referral out, it is not asked for, and the link's `?ref=` is still sent.
- All animations respect `prefers-reduced-motion`.
- Gujarati is behind a switch: the environment variable `NEXT_PUBLIC_GUJARATI_ENABLED`. Only with the value `true` at build time does the header show the language buttons and the site offer Gujarati. Missing or any other value: English only. A changed value shows after the next deploy.
- Fonts: Newsreader (display) and Hanken Grotesk (text), with Noto Serif Gujarati and Noto Sans Gujarati for Gujarati, loaded from Google Fonts in `app/layout.tsx`.

## Design system

The look comes from the Solarium design system, First Light, version 2.

- `app/styles/tokens_v2.css`, `app/styles/tailwind_theme_v2.css` and `app/styles/solarium.css` are copies of the design system's files. They are never edited: a new version of the design system replaces them file for file.
- Site rules go into `app/styles/site.css`, written with tokens only. The parts live in `app/components/ui/`.
- `npm run check:design` checks the code against the design rules (`docs/design_rules_v2.md`). `npm run build` runs it first, so any finding stops the build.
- Light theme only: no dark theme, no theme switch.
