import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { runCli, validateXmlLocal, validateXmlRemote } from '../cli.mjs';

const root = path.resolve(import.meta.dirname, '..');

test('validates clean XRechnung 3.0 XML fixture with 0 findings', () => {
  const xml = fs.readFileSync(path.join(root, 'fixtures/sample-xrechnung.xml'), 'utf8');
  const res = validateXmlLocal(xml, 'sample-xrechnung.xml');
  assert.equal(res.ok, true);
  assert.equal(res.findings.length, 0);
});

test('catches ZUGFeRD Minimum, BR-CO-09, BR-CO-15, BR-DE-6, and BT-10 violations', () => {
  const minXml = fs.readFileSync(path.join(root, 'fixtures/bad-zugferd-minimum.xml'), 'utf8');
  const minRes = validateXmlLocal(minXml, 'bad-zugferd-minimum.xml');
  assert.equal(minRes.ok, false);
  assert.ok(minRes.findings.some((f) => f.rule === 'ZUGFERD_PROFILE_NOT_EN16931'));

  const brokenUbl = `<?xml version="1.0"?>
  <Invoice xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2"
           xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2">
    <cbc:CustomizationID>urn:xeinkauf.de:kosit:xrechnung_3.0</cbc:CustomizationID>
    <cbc:ID>INV-99</cbc:ID>
    <cbc:IssueDate>2027-01-05</cbc:IssueDate>
    <cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>
    <cac:AccountingSupplierParty><cac:Party>
      <cac:PostalAddress><cac:Country><cbc:IdentificationCode>DE</cbc:IdentificationCode></cac:Country></cac:PostalAddress>
      <cac:PartyTaxScheme><cbc:CompanyID>123456</cbc:CompanyID></cac:PartyTaxScheme>
      <cac:Contact><cbc:Name>Ops</cbc:Name><cbc:ElectronicMail>a@example.de</cbc:ElectronicMail></cac:Contact>
    </cac:Party></cac:AccountingSupplierParty>
    <cac:TaxTotal><cbc:TaxAmount>19.00</cbc:TaxAmount></cac:TaxTotal>
    <cac:LegalMonetaryTotal><cbc:TaxExclusiveAmount>100.00</cbc:TaxExclusiveAmount><cbc:TaxInclusiveAmount>150.00</cbc:TaxInclusiveAmount></cac:LegalMonetaryTotal>
  </Invoice>`;
  const brokenRes = validateXmlLocal(brokenUbl, 'broken.xml');
  assert.equal(brokenRes.ok, false);
  const rules = brokenRes.findings.map((f) => f.rule);
  assert.ok(rules.includes('BR-DE-15 / BT-10'));
  assert.ok(rules.includes('BR-DE-6'));
  assert.ok(rules.includes('BR-CO-09'));
  assert.ok(rules.includes('BR-CO-15'));
});

test('validateXmlRemote calls einvoice-api.tryouraitools.com and surfaces $9 Starter Pass on 402', async () => {
  const xml = fs.readFileSync(path.join(root, 'fixtures/sample-xrechnung.xml'), 'utf8');
  const okRes = await validateXmlRemote(xml, {
    fetchImpl: async (url) => {
      assert.equal(url, 'https://einvoice-api.tryouraitools.com/v1/validate/peppol-en16931');
      return new Response(JSON.stringify({ valid: true, profile: 'XRechnung 3.0' }), { status: 200 });
    },
  });
  assert.equal(okRes.ok, true);

  const quotaRes = await validateXmlRemote(xml, {
    fetchImpl: async () => new Response(JSON.stringify({ error: 'QUOTA' }), { status: 402 }),
  });
  assert.equal(quotaRes.ok, false);
  assert.equal(quotaRes.quotaExceeded, true);
  assert.match(quotaRes.message, /einvoice-api\.tryouraitools\.com\/go\/solo\?tool=xrechnung-cli/);
  assert.match(quotaRes.message, /2 free calls\/day per IP/);
  assert.match(quotaRes.message, /00:00 UTC/);
  assert.match(quotaRes.message, /excludes eu-trade-api\.tryouraitools\.com/);
});

test('runCli prints de-erechnung-2027 UTM, clickable /go/solo & /go/team links, and scope', async () => {
  const res = await runCli([path.join(root, 'fixtures/sample-xrechnung.xml')]);
  assert.equal(res.exitCode, 0);
  assert.match(res.output, /de-erechnung-2027/);
  assert.match(res.output, /\[Unlock 1,000 Checks \(\$9 One-Time, Zero Auto-Renew\)\]\(https:\/\/einvoice-api\.tryouraitools\.com\/go\/solo\?tool=xrechnung-cli\)/);
  assert.match(res.output, /einvoice-api\.tryouraitools\.com\/go\/team\?tool=xrechnung-cli/);
  assert.match(res.output, /excludes eu-trade-api\.tryouraitools\.com/);
});

test('strict Track B compliance across all repo files', () => {
  const banned = [
    new RegExp(['useaitools', 'me'].join('\\.'), 'i'),
    new RegExp(['g', 'mail'].join('') + '\\.com', 'i'),
    new RegExp(['per', 'manent'].join('') + '|' + ['life', 'time'].join('') + '|' + ['for', 'ever'].join('') + '|' + ['per', 'petual'].join(''), 'i'),
    new RegExp(['u', 'sdt'].join('') + '|' + ['trc', '20'].join('') + '|' + ['erc', '20'].join(''), 'i'),
    new RegExp(['prod_7O6', 'F'].join('') + '|' + ['49/', 'mo'].join('') + '|\\b' + ['3/', 'day'].join('') + '\\b', 'i'),
    /\u2014|\u2013/,
  ];
  for (const rel of ['package.json', 'cli.mjs', 'README.md', 'tests/cli.test.mjs']) {
    const raw = fs.readFileSync(path.join(root, rel), 'utf8');
    for (const rx of banned) {
      assert.equal(rx.test(raw), false, `Compliance violation (${rx}) in ${rel}`);
    }
  }
});
