# What is xrechnung-zugferd-en16931-cli?

Zero-dependency Node.js CLI to validate German **XRechnung 3.0**, **ZUGFeRD**, **Peppol BIS 3.0**, and **EN 16931** e-invoice XML files locally ahead of Germany's **January 1, 2027 § 14 UStG E-Rechnung mandate**.

```bash
npx --yes xrechnung-zugferd-en16931-cli invoice.xml
```

- **Companion Web Validator (Free Browser)**: [tryouraitools.com/tools/peppol-en16931-xml-validator/](https://tryouraitools.com/tools/peppol-en16931-xml-validator/?utm_source=github&utm_campaign=de2027)
- **Germany 2027 E-Rechnung Guide & Hosted MCP Sandbox (`2 free calls/day per IP`, resets `00:00 UTC`)**: [einvoice-api.tryouraitools.com/de-erechnung-2027/](https://einvoice-api.tryouraitools.com/de-erechnung-2027/?utm_source=github&utm_campaign=de2027)
- **30-Day Solo Pass (`$9` one-time, 1,000 checks, zero auto-renew)**: [Unlock 1,000 Checks ($9 One-Time, Zero Auto-Renew)](https://einvoice-api.tryouraitools.com/go/solo?tool=xrechnung-cli) (Claim key at [einvoice-api.tryouraitools.com/claim](https://einvoice-api.tryouraitools.com/claim))
- **90-Day Team Pass (`$49` one-time, up to 5 devs, 15,000 shared checks, zero auto-renew)**: [Get $49 90d Team Pass](https://einvoice-api.tryouraitools.com/go/team?tool=xrechnung-cli)
- **Pass Scope**: `$9` / `$49` passes unlock **5 Track B KV gateways** (`einvoice-api.tryouraitools.com`, `slopsquat-api.tryouraitools.com`, `secops-api.tryouraitools.com`, `us-compliance-api.tryouraitools.com`, `pricing-api.tryouraitools.com`); **excludes `eu-trade-api.tryouraitools.com`**.

## Quickstart (`npx` or Clone)
```bash
# Run directly with zero dependencies (after npm publish)
npx --yes xrechnung-zugferd-en16931-cli fixtures/sample-xrechnung.xml
npx --yes xrechnung-zugferd-en16931-cli fixtures/sample-xrechnung.xml --json

# Or clone and run locally
git clone https://github.com/xiaomo945/xrechnung-zugferd-en16931-cli.git
cd xrechnung-zugferd-en16931-cli
node cli.mjs fixtures/sample-xrechnung.xml
node cli.mjs fixtures/bad-zugferd-minimum.xml
node cli.mjs fixtures/sample-xrechnung.xml --remote
```

## Example Output
```text
[xrechnung-zugferd-en16931-cli] sample-xrechnung.xml | UBL 2.1 (Invoice/CreditNote)
Local EN 16931 / XRechnung Check: PASS (0 findings)

[Unlock 1,000 Checks ($9 One-Time, Zero Auto-Renew)](https://einvoice-api.tryouraitools.com/go/solo?tool=xrechnung-cli)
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
