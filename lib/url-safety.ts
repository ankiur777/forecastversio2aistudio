import dns from 'node:dns/promises';
import net from 'node:net';

export const MAX_REDIRECTS = 5;
export const FETCH_TIMEOUT_MS = 9000;
export const MAX_BODY_BYTES = 256 * 1024; // 256 KB cap for HTML snippet checks

const USER_AGENT = 'Mozilla/5.0 (compatible; VidhataFinanceVerifier/1.0; +https://vidhatafinance.com)';

export function isPrivateOrReservedIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some(n => Number.isNaN(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true; // unspecified, RFC1918, loopback
    if (a === 169 && b === 254) return true; // link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
    if (a === 192 && b === 168) return true; // RFC1918
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast / reserved
    return false;
  }
  if (version === 6) {
    const lower = ip.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // unique local
    if (lower.startsWith('fe80') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) {
      return true; // link-local
    }
    if (lower.startsWith('ff')) return true; // multicast
    if (lower.startsWith('::ffff:')) {
      const mapped = lower.slice(7);
      if (net.isIP(mapped) === 4) return isPrivateOrReservedIp(mapped);
    }
    return false;
  }
  return true;
}

export function validateHttpUrlSyntax(raw: string): URL | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (parsed.username || parsed.password) return null;
    if (!parsed.hostname || parsed.hostname.length > 253) return null;
    const lowerHost = parsed.hostname.toLowerCase();
    if (lowerHost === 'localhost' || lowerHost.endsWith('.local') || lowerHost.endsWith('.internal')) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function assertSafePublicHost(url: URL): Promise<void> {
  const host = url.hostname.toLowerCase();
  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error('URL resolves to a restricted network address.');
    }
    return;
  }
  let records: { address: string; family: number }[];
  try {
    records = await dns.lookup(host, { all: true, verbatim: true });
  } catch {
    throw new Error(`Domain "${host}" could not be resolved.`);
  }
  if (!records || records.length === 0) {
    throw new Error(`Domain "${host}" has no reachable DNS records.`);
  }
  for (const r of records) {
    if (isPrivateOrReservedIp(r.address)) {
      throw new Error('URL resolves to a restricted network address.');
    }
  }
}

export type LinkCheckResult = {
  url: string;
  final_url: string;
  reachable: boolean;
  status: 'ok' | 'redirect_ok' | 'broken' | 'soft_404' | 'domain_mismatch' | 'product_mismatch' | 'login_required' | 'blocked' | 'unreachable';
  http_code: number | null;
  redirect_count: number;
  redirected: boolean;
  domain_match: boolean;
  product_match: boolean;
  requires_login: boolean;
  is_homepage_fallback: boolean;
  content_type: string | null;
  page_title: string | null;
  robots_allowed: boolean | null;
  error: string | null;
  checked_at: string;
};

export function normalizeRegisteredDomain(hostname: string): string {
  const h = hostname.toLowerCase().replace(/^www\./, '');
  const parts = h.split('.');
  if (parts.length >= 3) {
    const lastTwo = parts.slice(-2).join('.');
    if (['co.in', 'bank.in', 'gov.in', 'org.in', 'ac.in', 'net.in', 'fin.in'].includes(lastTwo)) {
      return parts.slice(-3).join('.');
    }
  }
  return parts.length >= 2 ? parts.slice(-2).join('.') : h;
}

export function extractDomainAliases(expectedWebsite: string | null | undefined, lenderName: string): string[] {
  const aliases = new Set<string>();
  if (expectedWebsite) {
    const parsed = validateHttpUrlSyntax(expectedWebsite);
    if (parsed) {
      aliases.add(normalizeRegisteredDomain(parsed.hostname));
    }
  }
  const n = lenderName.toLowerCase();
  const knownMap: [string[], string[]][] = [
    [['sbi', 'state bank of india'], ['sbi.co.in', 'sbi.bank.in', 'onlinesbi.sbi', 'homeloans.sbi']],
    [['hdfc bank', 'hdfc home'], ['hdfcbank.com', 'hdfc.bank.in', 'hdfc.com']],
    [['icici'], ['icicibank.com', 'icici.bank.in', 'icicihfc.com']],
    [['axis bank'], ['axisbank.com', 'axis.bank.in']],
    [['bank of baroda', 'bob'], ['bankofbaroda.in', 'bankofbaroda.bank.in']],
    [['pnb housing'], ['pnbhousing.com']],
    [['pnb', 'punjab national'], ['pnbindia.in', 'pnb.bank.in']],
    [['canara'], ['canarabank.com', 'canarabank.bank.in']],
    [['union bank'], ['unionbankofindia.co.in', 'unionbankofindia.bank.in']],
    [['kotak'], ['kotak.com', 'kotak.bank.in']],
    [['idfc'], ['idfcfirstbank.com', 'idfcbank.com', 'idfcfirst.bank.in']],
    [['federal bank'], ['federalbank.co.in', 'federal.bank.in']],
    [['indusind'], ['indusind.com', 'indusind.bank.in']],
    [['lic housing', 'lichfl'], ['lichousing.com']],
    [['bajaj finserv', 'bajaj finance'], ['bajajfinserv.in', 'bajajhousingfinance.in']],
    [['tata capital'], ['tatacapital.com']],
    [['l&t finance', 'ltfs'], ['ltfs.com']],
    [['aditya birla'], ['adityabirlacapital.com']],
    [['fullerton', 'smfg'], ['smfgindiacredit.com', 'fullertonindia.com']],
    [['muthoot'], ['muthootfinance.com']],
    [['manappuram'], ['manappuram.com']],
    [['yes bank'], ['yesbank.in', 'yes.bank.in']],
    [['rbl'], ['rblbank.com', 'rbl.bank.in']],
    [['bandhan'], ['bandhanbank.com', 'bandhan.bank.in']],
    [['au small'], ['aubank.in', 'au.bank.in']],
    [['bank of india'], ['bankofindia.co.in', 'bankofindia.bank.in']],
    [['indian bank'], ['indianbank.in', 'indianbank.bank.in']],
    [['bank of maharashtra'], ['bankofmaharashtra.in', 'bankofmaharashtra.bank.in']],
    [['central bank'], ['centralbankofindia.co.in', 'centralbank.bank.in']],
    [['uco bank'], ['ucobank.com', 'uco.bank.in']],
    [['iob', 'indian overseas'], ['iob.in', 'iob.bank.in']],
    [['karur vysya', 'kvb'], ['kvb.co.in', 'kvb.bank.in']],
    [['south indian bank'], ['southindianbank.com', 'southindianbank.bank.in']],
    [['city union'], ['cityunionbank.com', 'cityunionbank.bank.in']],
    [['idbi'], ['idbibank.in', 'idbi.bank.in']],
    [['iifl'], ['iifl.com']],
    [['piramal'], ['piramalfinance.com']],
    [['hero fincorp'], ['herofincorp.com']],
    [['chola', 'cholamandalam'], ['cholamandalam.com']],
    [['shriram'], ['shriramfinance.in']],
    [['mahindra finance'], ['mahindrafinance.com']],
    [['lendingkart'], ['lendingkart.com']],
    [['credila'], ['credila.com']],
    [['aadhar housing'], ['aadharhousing.com']],
    [['aptus'], ['aptusindia.com']],
    [['aavas'], ['aavas.in']],
    [['home first'], ['homefirstindia.com']],
    [['can fin'], ['canfinhomes.com']],
    [['gichf', 'gic housing'], ['gichfindia.com']],
    [['hudco'], ['hudco.org']],
  ];
  for (const [keywords, domains] of knownMap) {
    if (keywords.some(k => n.includes(k))) {
      for (const d of domains) aliases.add(d);
    }
  }
  return Array.from(aliases);
}

export function doesDomainMatch(finalUrl: string, expectedWebsite: string | null | undefined, lenderName: string): boolean {
  const parsed = validateHttpUrlSyntax(finalUrl);
  if (!parsed) return false;
  const actualReg = normalizeRegisteredDomain(parsed.hostname);
  const aliases = extractDomainAliases(expectedWebsite, lenderName);
  if (aliases.length === 0) return true;
  if (aliases.some(a => actualReg === a || parsed.hostname.toLowerCase().endsWith('.' + a))) {
    return true;
  }
  // Allow RBI .bank.in migration matching on brand stem (e.g., foo.com -> foo.bank.in)
  const actualStem = actualReg.split('.')[0].replace(/bank|india/g, '');
  if (actualReg.endsWith('.bank.in') && actualStem.length >= 3) {
    return aliases.some(a => a.split('.')[0].replace(/bank|india/g, '') === actualStem);
  }
  return false;
}

const PRODUCT_KEYWORDS: Record<string, string[]> = {
  'Home Loan': ['home loan', 'housing loan', 'home-loan', 'housing-finance', 'homeloan'],
  'Home Loan Top-up': ['top-up', 'top up', 'home loan', 'housing loan'],
  'Personal Loan': ['personal loan', 'personal-loan', 'xpress credit', 'insta loan'],
  'Business Loan': ['business loan', 'business-loan', 'msme', 'sme loan', 'enterprise loan'],
  'Business Loan Top-up': ['business', 'top-up', 'top up', 'msme'],
  'MSME Loan': ['msme', 'sme', 'mudra', 'business loan', 'enterprise'],
  'Working Capital Loan': ['working capital', 'msme', 'cash credit', 'overdraft', 'business'],
  'Cash Credit': ['cash credit', 'working capital', 'msme', 'overdraft', 'business'],
  'Overdraft': ['overdraft', 'dropline', 'working capital', 'msme', 'business'],
  'Loan Against Property': ['loan against property', 'lap', 'mortgage', 'property loan', 'loan-against-property'],
  'Mortgage Loan': ['mortgage', 'loan against property', 'lap', 'property loan'],
  'New Car Loan': ['car loan', 'auto loan', 'vehicle loan', 'new car', 'car-loan'],
  'Used Car Loan': ['used car', 'pre-owned car', 'car loan', 'auto loan', 'vehicle loan'],
  'Commercial Vehicle Loan': ['commercial vehicle', 'vehicle loan', 'cv loan', 'truck', 'fleet'],
  'Gold Loan': ['gold loan', 'gold-loan', 'jewel loan', 'ornament'],
  'Loan Balance Transfer': ['balance transfer', 'refinance', 'takeover', 'home loan', 'personal loan', 'loan'],
};

function matchesProductKeywords(productName: string, urlStr: string, title: string, textSnippet: string): boolean {
  const kws = PRODUCT_KEYWORDS[productName];
  if (!kws || kws.length === 0) return true;
  const hay = `${urlStr} ${title} ${textSnippet}`.toLowerCase();
  return kws.some(kw => hay.includes(kw));
}

function extractTitleAndText(html: string): { title: string | null; text: string } {
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const title = titleMatch
    ? titleMatch[1].replace(/\s+/g, ' ').replace(/&amp;/g, '&').replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').trim().slice(0, 140)
    : null;
  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 6000);
  return { title, text: stripped };
}

async function readBoundedBody(res: Response, limit: number): Promise<string> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (total < limit) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const slice = total + value.length > limit ? value.subarray(0, limit - total) : value;
      chunks.push(slice);
      total += slice.length;
      if (total >= limit) break;
    }
  } finally {
    try {
      await reader.cancel();
    } catch {
      // ignore cancel errors
    }
  }
  return Buffer.concat(chunks.map(c => Buffer.from(c))).toString('utf8');
}

async function checkRobotsAllowed(url: URL): Promise<boolean | null> {
  try {
    const robotsUrl = new URL('/robots.txt', url.origin);
    await assertSafePublicHost(robotsUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      const res = await fetch(robotsUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: { 'User-Agent': USER_AGENT },
      });
      if (!res.ok) return null;
      const text = await readBoundedBody(res, 16384);
      const lines = text.split(/\r?\n/);
      let applies = false;
      const path = url.pathname || '/';
      for (const rawLine of lines) {
        const line = rawLine.split('#')[0].trim();
        if (!line) continue;
        const lower = line.toLowerCase();
        if (lower.startsWith('user-agent:')) {
          const ua = line.slice(11).trim().toLowerCase();
          applies = ua === '*' || ua.includes('vidhata');
        } else if (applies && lower.startsWith('disallow:')) {
          const rule = line.slice(9).trim();
          if (rule === '/') return false;
          if (rule && path.startsWith(rule)) return false;
        }
      }
      return true;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

export async function safeFetchPage(
  rawUrl: string,
  options?: { checkRobots?: boolean }
): Promise<{
  finalUrl: string;
  httpCode: number;
  redirectCount: number;
  contentType: string | null;
  title: string | null;
  text: string;
  robotsAllowed: boolean | null;
}> {
  let currentUrl = validateHttpUrlSyntax(rawUrl);
  if (!currentUrl) throw new Error('Invalid or unsupported URL (only http/https allowed).');

  let robotsAllowed: boolean | null = null;
  if (options?.checkRobots) {
    robotsAllowed = await checkRobotsAllowed(currentUrl);
    if (robotsAllowed === false) {
      throw new Error('Blocked by website robots.txt policy.');
    }
  }

  let redirectCount = 0;
  let lastRes: Response | null = null;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertSafePublicHost(currentUrl);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.5',
          'Accept-Language': 'en-IN,en;q=0.9',
        },
      });
      lastRes = res;

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) break;
        if (redirectCount >= MAX_REDIRECTS) {
          throw new Error('Too many redirects.');
        }
        const nextUrl = validateHttpUrlSyntax(new URL(location, currentUrl).toString());
        if (!nextUrl) throw new Error('Redirect points to an invalid URL.');
        currentUrl = nextUrl;
        redirectCount += 1;
        continue;
      }
      break;
    } finally {
      clearTimeout(timer);
    }
  }

  if (!lastRes) throw new Error('No response received.');
  const contentType = lastRes.headers.get('content-type');
  const isText = !contentType || /text\/html|text\/plain|application\/xhtml/i.test(contentType);
  const body = isText ? await readBoundedBody(lastRes, MAX_BODY_BYTES) : '';
  const { title, text } = isText ? extractTitleAndText(body) : { title: null, text: '' };

  return {
    finalUrl: currentUrl.toString(),
    httpCode: lastRes.status,
    redirectCount,
    contentType,
    title,
    text,
    robotsAllowed,
  };
}

export async function safeVerifyBankLink(params: {
  url: string;
  expectedWebsite?: string | null;
  lenderName: string;
  productName: string;
  isWebsiteField?: boolean;
}): Promise<LinkCheckResult> {
  const checkedAt = new Date().toISOString();
  const base: LinkCheckResult = {
    url: params.url,
    final_url: params.url,
    reachable: false,
    status: 'unreachable',
    http_code: null,
    redirect_count: 0,
    redirected: false,
    domain_match: false,
    product_match: false,
    requires_login: false,
    is_homepage_fallback: false,
    content_type: null,
    page_title: null,
    robots_allowed: null,
    error: null,
    checked_at: checkedAt,
  };

  if (!validateHttpUrlSyntax(params.url)) {
    return { ...base, status: 'broken', error: 'Invalid URL format.' };
  }

  try {
    const res = await safeFetchPage(params.url, { checkRobots: false });
    const finalParsed = validateHttpUrlSyntax(res.finalUrl);
    const redirected = res.redirectCount > 0 || res.finalUrl !== params.url;
    const domainMatch = doesDomainMatch(res.finalUrl, params.expectedWebsite, params.lenderName);
    const isPdf = Boolean(res.contentType && /application\/pdf/i.test(res.contentType));
    const isHomepage = finalParsed ? finalParsed.pathname === '/' || finalParsed.pathname === '' : false;
    const titleAndText = `${res.title || ''} ${res.text.slice(0, 1500)}`.toLowerCase();

    const soft404 =
      /page not found|404 error|error 404|we couldn['’]t find|sorry, this page|no longer available/i.test(titleAndText) &&
      res.httpCode < 400;
    const loginWall =
      res.httpCode === 401 ||
      /netbanking login|sign in to continue|please log ?in to view|customer login required/i.test(res.title || '') ||
      /\/login\b|\/signin\b|netbanking\./i.test(res.finalUrl);
    const captchaOrBlock =
      res.httpCode === 403 ||
      res.httpCode === 429 ||
      /access denied|just a moment|attention required|verify you are human|captcha/i.test(res.title || '');

    const productMatch =
      params.isWebsiteField || isPdf
        ? true
        : matchesProductKeywords(params.productName, res.finalUrl, res.title || '', res.text.slice(0, 3000));

    let status: LinkCheckResult['status'] = 'ok';
    let error: string | null = null;

    if (res.httpCode >= 400) {
      if (captchaOrBlock) {
        status = 'blocked';
        error = `HTTP ${res.httpCode} — access protected / bot protection (manual check needed).`;
      } else if (loginWall) {
        status = 'login_required';
        error = `HTTP ${res.httpCode} — requires login or authentication.`;
      } else {
        status = 'broken';
        error = `HTTP ${res.httpCode} returned by server.`;
      }
    } else if (soft404) {
      status = 'soft_404';
      error = 'Page returned HTTP 200 but appears to be a "Page Not Found" screen.';
    } else if (loginWall) {
      status = 'login_required';
      error = 'Destination redirects to a login screen — manual verification required.';
    } else if (captchaOrBlock) {
      status = 'blocked';
      error = 'Destination shows a verification/CAPTCHA wall — manual verification required.';
    } else if (!domainMatch) {
      status = 'domain_mismatch';
      error = `Destination domain (${finalParsed?.hostname || res.finalUrl}) does not match ${params.lenderName}.`;
    } else if (!params.isWebsiteField && !isPdf && isHomepage && params.productName) {
      status = 'product_mismatch';
      error = 'Redirects to generic bank homepage instead of a loan product page.';
    } else if (!productMatch) {
      status = 'product_mismatch';
      error = `Page content does not appear to match "${params.productName}".`;
    } else if (redirected) {
      status = 'redirect_ok';
    }

    return {
      url: params.url,
      final_url: res.finalUrl,
      reachable: res.httpCode >= 200 && res.httpCode < 400 && !soft404,
      status,
      http_code: res.httpCode,
      redirect_count: res.redirectCount,
      redirected,
      domain_match: domainMatch,
      product_match: productMatch,
      requires_login: loginWall,
      is_homepage_fallback: isHomepage,
      content_type: res.contentType,
      page_title: res.title,
      robots_allowed: res.robotsAllowed,
      error,
      checked_at: checkedAt,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to reach URL.';
    return {
      ...base,
      status: /abort|timeout/i.test(msg) ? 'unreachable' : 'unreachable',
      error: /abort/i.test(msg) ? 'Connection timed out (manual check needed).' : msg,
    };
  }
}
