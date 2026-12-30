#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const LIVE_VALIDATE_API_URL = 'https://einvoice-api.tryouraitools.com/v1/validate/peppol-en16931';
export const DE_ERECHNUNG_GUIDE_URL = 'https://einvoice-api.tryouraitools.com/de-erechnung-2027/?utm_source=github&utm_campaign=de2027';
export const WEB_VALIDATOR_URL = 'https://tryouraitools.com/tools/peppol-en16931-xml-validator/?utm_source=github&utm_campaign=de2027';
export const GO_SOLO_URL = 'https://einvoice-api.tryouraitools.com/go/solo?tool=xrechnung-cli';
export const GO_TEAM_URL = 'https://einvoice-api.tryouraitools.com/go/team?tool=xrechnung-cli';
export const CREEM_STARTER_PASS_9_URL = 'https://www.creem.io/product/prod_2yrRHr0OZdowtBmDmryynL';
export const KEY_CLAIM_URL = 'https://einvoice-api.tryouraitools.com/claim';
export const PASS_SCOPE_NOTE = 'Scope: $9 30d Solo (1,000 checks) & $49 90d Team (5 devs, 15,000 shared checks, zero auto-renew) unlock 5 Track B KV gateways (incl. einvoice-api.tryouraitools.com); excludes eu-trade-api.tryouraitools.com.';

export function isEinvoiceXml(xmlText) {
  return /<(?:[A-Za-z0-9_-]+:)?(?:Invoice|CreditNote|CrossIndustryInvoice)\b/i.test(String(xmlText || ''));
}

export function detectProfile(xmlText) {
  const xml = String(xmlText || '');
  const isCii = /<(?:[A-Za-z0-9_-]+:)?CrossIndustryInvoice\b/i.test(xml);
  const custMatch = xml.match(/<(?:[A-Za-z0-9_-]+:)?CustomizationID\b[^>]*>([^<]+)</i)
    || xml.match(/<(?:[A-Za-z0-9_-]+:)?GuidelineSpecifiedDocumentContextParameter[\s\S]*?<(?:[A-Za-z0-9_-]+:)?ID\b[^>]*>([^<]+)</i);
  const customizationId = custMatch ? custMatch[1].trim() : '';
  const isZugferdMinimumOrBasicWl = /:(?:profile:)?(?:minimum|basic-?wl)\b/i.test(customizationId)
    || /\b(?:zugferd|factur-?x)[^<]*(?:minimum|basic-?wl)\b/i.test(customizationId);
  const isGermanXrechnung = /xrechnung/i.test(xml)
    || /<(?:\w+:)?(?:IdentificationCode|CountryID)>\s*DE\s*</i.test(xml);
  return {
    format: isCii ? 'UN/CEFACT CII (ZUGFeRD/XRechnung)' : 'UBL 2.1 (Invoice/CreditNote)',
    isCii,
    customizationId,
    isZugferdMinimumOrBasicWl,
    isGermanXrechnung,
  };
}

export function extractTagValue(xml, localNames) {
  const names = Array.isArray(localNames) ? localNames : [localNames];
  for (const name of names) {
    const rx = new RegExp(`<(?:[A-Za-z0-9_-]+:)?${name}\\b[^>]*>([^<]+)</(?:[A-Za-z0-9_-]+:)?${name}>`, 'i');
    const m = String(xml || '').match(rx);
    if (m && m[1] && m[1].trim()) return m[1].trim();
  }
  return null;
}

export function validateIbanMod97(rawIban) {
  const clean = String(rawIban || '').replace(/\s+/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(clean)) return false;
  const rearranged = clean.slice(4) + clean.slice(0, 4);
  let digits = '';
  for (const ch of rearranged) {
    const code = ch.charCodeAt(0);
    digits += code >= 65 && code <= 90 ? String(code - 55) : ch;
  }
  let rem = 0;
  for (let i = 0; i < digits.length; i += 1) {
    rem = (rem * 10 + Number(digits[i])) % 97;
  }
  return rem === 1;
}

export function validateXmlLocal(xmlText, fileLabel = 'invoice.xml') {
  const xml = String(xmlText || '');
  if (!isEinvoiceXml(xml)) {
    return {
      ok: false,
      file: fileLabel,
      format: 'Unknown XML',
      findings: [{ rule: 'XML_ROOT', severity: 'CRITICAL', detail: 'Not a recognized UBL 2.1 Invoice/CreditNote or UN/CEFACT CrossIndustryInvoice XML.' }],
    };
  }

  const profile = detectProfile(xml);
  const findings = [];

  if (profile.isZugferdMinimumOrBasicWl) {
    findings.push({
      rule: 'ZUGFERD_PROFILE_NOT_EN16931',
      severity: 'CRITICAL',
      detail: `Profile "${profile.customizationId}" (ZUGFeRD Minimum / Basic-WL) is NOT EN 16931 compliant for Germany 2027 § 14 UStG. Use Comfort / Extended or XRechnung 3.0.`,
    });
  }

  const invoiceId = extractTagValue(xml, ['ID']);
  if (!invoiceId) {
    findings.push({ rule: 'BR-02 / BT-1', severity: 'CRITICAL', detail: 'Missing mandatory Invoice Number (BT-1).' });
  }

  const issueDate = extractTagValue(xml, ['IssueDate', 'DateTimeString']);
  if (!issueDate) {
    findings.push({ rule: 'BR-03 / BT-2', severity: 'CRITICAL', detail: 'Missing mandatory IssueDate (BT-2).' });
  } else if (!profile.isCii && !/^\d{4}-\d{2}-\d{2}$/.test(issueDate)) {
    findings.push({ rule: 'BT-2', severity: 'HIGH', detail: `UBL IssueDate "${issueDate}" must use YYYY-MM-DD format.` });
  }

  const currency = extractTagValue(xml, ['DocumentCurrencyCode', 'InvoiceCurrencyCode']);
  if (!currency || !/^[A-Z]{3}$/.test(currency)) {
    findings.push({ rule: 'BR-05 / BT-5', severity: 'CRITICAL', detail: 'Missing or invalid ISO 4217 currency code (BT-5).' });
  }

  // BT-10 / BR-DE-15 BuyerReference (Leitweg-ID)
  const buyerRef = extractTagValue(xml, ['BuyerReference']);
  if (profile.isGermanXrechnung && !buyerRef) {
    findings.push({ rule: 'BR-DE-15 / BT-10', severity: 'CRITICAL', detail: 'Missing BuyerReference / Leitweg-ID (BT-10) required for German XRechnung 3.0.' });
  }

  // BR-DE-2 / BR-DE-5 / BR-DE-6 / BR-DE-7 Seller Contact (Name, Telephone, Email)
  if (profile.isGermanXrechnung) {
    const contactBlockMatch = xml.match(/<(?:[A-Za-z0-9_-]+:)?(?:Contact|DefinedTradeContact)\b[\s\S]*?<\/(?:[A-Za-z0-9_-]+:)?(?:Contact|DefinedTradeContact)>/i);
    if (!contactBlockMatch) {
      findings.push({ rule: 'BR-DE-2 / BR-DE-6', severity: 'HIGH', detail: 'Missing Seller Contact block (Name, Telephone BR-DE-6, ElectronicMail BR-DE-7).' });
    } else {
      const contactXml = contactBlockMatch[0];
      const phone = extractTagValue(contactXml, ['Telephone', 'CompleteNumber']);
      const email = extractTagValue(contactXml, ['ElectronicMail', 'URIID']);
      if (!phone) {
        findings.push({ rule: 'BR-DE-6', severity: 'HIGH', detail: 'Missing Seller Contact Telephone (BR-DE-6 / BG-6).' });
      }
      if (!email) {
        findings.push({ rule: 'BR-DE-7', severity: 'HIGH', detail: 'Missing Seller Contact ElectronicMail (BR-DE-7 / BT-43).' });
      }
    }
  }

  // BR-CO-09 Seller / Buyer VAT ID country prefix format check (BT-31 / BT-48)
  const vatMatches = [
    ...xml.matchAll(/<(?:[A-Za-z0-9_-]+:)?PartyTaxScheme[\s\S]*?<(?:[A-Za-z0-9_-]+:)?CompanyID\b[^>]*>([^<]+)<\/(?:[A-Za-z0-9_-]+:)?CompanyID>/gi),
    ...xml.matchAll(/<(?:[A-Za-z0-9_-]+:)?SpecifiedTaxRegistration[\s\S]*?<(?:[A-Za-z0-9_-]+:)?ID\b[^>]*schemeID=["']VA["'][^>]*>([^<]+)<\/(?:[A-Za-z0-9_-]+:)?ID>/gi),
  ];
  if (vatMatches.length === 0) {
    const hasTaxId = /<(?:[A-Za-z0-9_-]+:)?(?:CompanyID|SpecifiedTaxRegistration)\b/i.test(xml);
    if (!hasTaxId) {
      findings.push({ rule: 'BR-CO-09 / BT-31', severity: 'HIGH', detail: 'Missing Seller VAT ID (BT-31) or Tax Registration ID (BT-32).' });
    }
  } else {
    for (const vm of vatMatches) {
      const vatId = vm[1].trim();
      if (!/^[A-Z]{2}[A-Z0-9+*]{2,14}$/.test(vatId)) {
        findings.push({
          rule: 'BR-CO-09',
          severity: 'HIGH',
          detail: `VAT identifier "${vatId}" must begin with a 2-letter ISO 3166-1 alpha-2 country code (e.g. DE123456789).`,
        });
      }
    }
  }

  // IBAN ISO 13616 Mod-97
  const ibanMatch = xml.match(/<(?:[A-Za-z0-9_-]+:)?(?:PayeeFinancialAccount|PayeePartyCreditorFinancialAccount)[\s\S]*?<(?:[A-Za-z0-9_-]+:)?(?:ID|IBANID)\b[^>]*>([^<]+)</i);
  if (ibanMatch && ibanMatch[1] && !validateIbanMod97(ibanMatch[1])) {
    findings.push({ rule: 'IBAN_MOD97', severity: 'CRITICAL', detail: `Payee IBAN "${ibanMatch[1].trim()}" failed Mod-97 checksum.` });
  }

  // BR-CO-15 TaxInclusiveAmount = TaxExclusiveAmount + TaxAmount
  const taxExcl = Number(extractTagValue(xml, ['TaxExclusiveAmount', 'TaxBasisTotalAmount']));
  const taxAmt = Number(extractTagValue(xml, ['TaxAmount', 'TaxTotalAmount']));
  const taxIncl = Number(extractTagValue(xml, ['TaxInclusiveAmount', 'GrandTotalAmount']));
  if (Number.isFinite(taxExcl) && Number.isFinite(taxAmt) && Number.isFinite(taxIncl)) {
    const expected = Math.round((taxExcl + taxAmt) * 100) / 100;
    const actual = Math.round(taxIncl * 100) / 100;
    if (Math.abs(expected - actual) > 0.02) {
      findings.push({
        rule: 'BR-CO-15',
        severity: 'CRITICAL',
        detail: `TaxInclusiveAmount (${actual.toFixed(2)}) != TaxExclusiveAmount (${taxExcl.toFixed(2)}) + TaxAmount (${taxAmt.toFixed(2)}) = ${expected.toFixed(2)}.`,
      });
    }
  }

  return {
    ok: findings.length === 0,
    file: fileLabel,
    format: profile.format,
    customizationId: profile.customizationId,
    isGermanXrechnung: profile.isGermanXrechnung,
    findings,
  };
}

export async function validateXmlRemote(xmlText, { apiKey = '', fetchImpl = fetch } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey.trim()}`;
  const res = await fetchImpl(LIVE_VALIDATE_API_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify({ invoiceXml: xmlText }),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 402 || res.status === 429) {
    return {
      ok: false,
      quotaExceeded: true,
      status: res.status,
      upgrade_url: GO_SOLO_URL,
      team_url: GO_TEAM_URL,
      message: data.message || [
        `[Unlock 1,000 Checks ($9 One-Time, Zero Auto-Renew)](${GO_SOLO_URL})`,
        'Free quota reached: 2 free calls/day per IP. Quota resets daily at 00:00 UTC.',
        `$9 30d Solo Pass (1,000 checks) | [$49 90d Team Pass (5 devs, 15,000 shared checks, zero auto-renew)](${GO_TEAM_URL}) | [Claim key](${KEY_CLAIM_URL})`,
        PASS_SCOPE_NOTE,
      ].join('\n'),
    };
  }
  if (!res.ok && res.status !== 422) {
    throw new Error(`Remote API error HTTP ${res.status}`);
  }
  const errors = Array.isArray(data.errors) ? data.errors : Array.isArray(data.violations) ? data.violations : [];
  return {
    ok: Boolean(data.valid === true || (res.status === 200 && errors.length === 0)),
    status: res.status,
    profile: data.profile || data.standard || 'EN 16931 / XRechnung 3.0',
    errors,
  };
}

export function parseArgs(argv) {
  const opts = { target: '', remote: false, json: false, help: false };
  for (const arg of argv) {
    if (arg === '--remote') opts.remote = true;
    else if (arg === '--json') opts.json = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else if (!arg.startsWith('-') && !opts.target) opts.target = arg;
  }
  return opts;
}

export async function runCli(argv, { fetchImpl = fetch, apiKey = process.env.EINVOICE_API_KEY || '' } = {}) {
  const opts = parseArgs(argv);
  if (opts.help || !opts.target) {
    return {
      exitCode: opts.help ? 0 : 1,
      output: [
        'Usage: node cli.mjs <invoice.xml> [--remote] [--json]',
        '',
        'Checks German XRechnung 3.0, ZUGFeRD & EN 16931 rules locally:',
        '  BR-CO-09 (VAT prefix), BR-CO-15 (tax totals), BR-DE-6/7 (contact), BT-10 (Leitweg-ID), ZUGFeRD Minimum block',
        `Germany 2027 Guide: ${DE_ERECHNUNG_GUIDE_URL}`,
        `Browser Validator: ${WEB_VALIDATOR_URL}`,
        `[Unlock 1,000 Checks ($9 One-Time, Zero Auto-Renew)](${GO_SOLO_URL})`,
        `[Team 90d Pass - 5 Devs, 15,000 Shared ($49 One-Time, Zero Auto-Renew)](${GO_TEAM_URL})`,
        PASS_SCOPE_NOTE,
      ].join('\n'),
    };
  }

  const absPath = path.resolve(opts.target);
  if (!fs.existsSync(absPath)) {
    return { exitCode: 1, output: `File not found: ${absPath}` };
  }
  const xmlText = fs.readFileSync(absPath, 'utf8');
  const local = validateXmlLocal(xmlText, path.basename(absPath));

  let remote = null;
  if (opts.remote) {
    remote = await validateXmlRemote(xmlText, { apiKey, fetchImpl });
  }

  const passed = local.ok && (!remote || remote.ok);
  if (opts.json) {
    return {
      exitCode: passed ? 0 : 1,
      output: JSON.stringify({
        local,
        remote,
        links: {
          guide: DE_ERECHNUNG_GUIDE_URL,
          webValidator: WEB_VALIDATOR_URL,
          upgrade_url: GO_SOLO_URL,
          team_url: GO_TEAM_URL,
          claim: KEY_CLAIM_URL,
          starterPass9: CREEM_STARTER_PASS_9_URL,
          scope: PASS_SCOPE_NOTE,
        },
      }, null, 2),
    };
  }

  const lines = [
    `[xrechnung-zugferd-en16931-cli] ${local.file} | ${local.format}`,
    `Local EN 16931 / XRechnung Check: ${local.ok ? 'PASS (0 findings)' : `FAIL (${local.findings.length} finding(s))`}`,
  ];
  for (const f of local.findings) {
    lines.push(`  - [${f.severity}] ${f.rule}: ${f.detail}`);
  }
  if (remote) {
    lines.push(`Remote KoSIT / EN 16931 API: ${remote.ok ? 'PASS' : `FAIL (${remote.errors?.length || 0} error(s))`}`);
    if (remote.message) lines.push(`  ${remote.message}`);
  }
  lines.push(
    '',
    `[Unlock 1,000 Checks ($9 One-Time, Zero Auto-Renew)](${GO_SOLO_URL})`,
    `[$49 90d Team Pass (5 devs, 15,000 shared checks, zero auto-renew)](${GO_TEAM_URL}) | Claim key: ${KEY_CLAIM_URL}`,
    'Hosted free tier: 2 free calls/day per IP, resets daily at 00:00 UTC.',
    PASS_SCOPE_NOTE,
    `Germany 2027 E-Rechnung Guide: ${DE_ERECHNUNG_GUIDE_URL}`,
    `Browser XML Validator: ${WEB_VALIDATOR_URL}`,
  );
  return { exitCode: passed ? 0 : 1, output: lines.join('\n') };
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  runCli(process.argv.slice(2))
    .then((res) => {
      console.log(res.output);
      process.exitCode = res.exitCode;
    })
    .catch((err) => {
      console.error(err instanceof Error ? err.message : String(err));
      process.exitCode = 1;
    });
}
