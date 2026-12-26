# XRechnung 3.0, ZUGFeRD & EN 16931 XML Validator CLI

Zero-dependency Node.js CLI to validate German **XRechnung 3.0**, **ZUGFeRD**, **Peppol BIS 3.0**, and **EN 16931** e-invoice XML files ahead of Germany's **January 1, 2027 § 14 UStG E-Rechnung mandate**.

- **Germany 2027 E-Rechnung Guide & Live API Sandbox**: [einvoice-api.tryouraitools.com/de-erechnung-2027/](https://einvoice-api.tryouraitools.com/de-erechnung-2027/?utm_source=github&utm_campaign=de2027)
- **30-Day Starter Pass ($9 for 1,000 live EN 16931 / KoSIT checks)**: [Get $9 Starter Pass via Creem](https://www.creem.io/product/prod_2yrRHr0OZdowtBmDmryynL) (Claim key at [einvoice-api.tryouraitools.com/claim](https://einvoice-api.tryouraitools.com/claim))
- **Starter Pro Monthly ($49/mo, 10,000 live checks/mo, cancel anytime)**: [Get Monthly Pro via Creem](https://www.creem.io/product/prod_7O6FEwgIIW0GwdAYcWuif2)
- **Free Browser Validator**: [tryouraitools.com/tools/peppol-en16931-xml-validator/](https://tryouraitools.com/tools/peppol-en16931-xml-validator/?utm_source=github&utm_campaign=de2027)

## Quickstart (Zero `npm install` Needed)
```bash
git clone https://github.com/xiaomo945/xrechnung-zugferd-en16931-cli.git
cd xrechnung-zugferd-en16931-cli

# Validate sample XRechnung 3.0 XML locally
node cli.mjs fixtures/sample-xrechnung.xml

# Catch non-EN-16931 ZUGFeRD Minimum profile
node cli.mjs fixtures/bad-zugferd-minimum.xml

# Optional live API validation against einvoice-api.tryouraitools.com
node cli.mjs fixtures/sample-xrechnung.xml --remote
```

## Rules Checked Locally
- **ZUGFeRD `Minimum` / `Basic-WL` Rejection**: Blocks non-EN-16931 ZUGFeRD profiles that fail the 2027 § 14 UStG mandate.
- **`BT-10` / `BR-DE-15`**: German XRechnung `BuyerReference` / Leitweg-ID presence.
- **`BR-DE-2` / `BR-DE-6` / `BR-DE-7`**: Seller Contact Name, Telephone (`BR-DE-6`), and ElectronicMail.
- **`BR-CO-09`**: Seller/Buyer VAT ID ISO 3166-1 alpha-2 country prefix format (`DE...`).
- **`BR-CO-15`**: `TaxInclusiveAmount == TaxExclusiveAmount + TaxAmount` arithmetic verification.
- **IBAN Mod-97**: ISO 13616 payee IBAN checksum check.

## Tests
```bash
npm test
```
