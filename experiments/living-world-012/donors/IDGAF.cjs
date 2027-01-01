/* IDGAF-001 local exchange specimen. MIT License. No services, cookies, or trackers. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.IDGAF = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const SCHEMA = 'idgaf/record/v0';
  const BUNDLE = 'idgaf/bundle/v0';
  const KINDS = new Set(['post', 'withdraw', 'proposal', 'response', 'claim', 'confirmation']);
  const STOP = new Set('a an and are as at be by for from i in is it my of on or our the their this to we with you your need have want can some help free work'.split(' '));
  function cryptoApi() {
    const c = globalThis.crypto;
    if (!c || !c.subtle || !c.getRandomValues) throw new Error('WebCrypto is unavailable. Use a modern browser, or localhost; no insecure fallback is allowed.');
    return c;
  }
  function canonical(x) {
    if (Array.isArray(x)) return '[' + x.map(canonical).join(',') + ']';
    if (x && typeof x === 'object') return '{' + Object.keys(x).sort().map(k => JSON.stringify(k) + ':' + canonical(x[k])).join(',') + '}';
    if (x === null || typeof x === 'string' || typeof x === 'boolean' || (typeof x === 'number' && Number.isFinite(x))) return JSON.stringify(x);
    throw new Error('Unsupported value in signed record');
  }
  const bytes = s => new TextEncoder().encode(s);
  const hex = b => Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join('');
  const b64 = b => {
    const raw = Array.from(new Uint8Array(b)).map(x => String.fromCharCode(x)).join('');
    return btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const unb64 = s => {
    if (typeof s !== 'string' || !/^[A-Za-z0-9_-]+$/.test(s)) throw new Error('Malformed base64url');
    const raw = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4));
    return Uint8Array.from(raw, c => c.charCodeAt(0));
  };
  async function sha(s) { return hex(await cryptoApi().subtle.digest('SHA-256', bytes(s))); }
  function publicCore(k) {
    if (!k || k.kty !== 'EC' || k.crv !== 'P-256' || typeof k.x !== 'string' || typeof k.y !== 'string') throw new Error('Not a P-256 public key');
    return { kty: 'EC', crv: 'P-256', x: k.x, y: k.y };
  }
  async function actorId(publicKey) { return 'world:' + await sha('idgaf/actor/v0:' + canonical(publicCore(publicKey))); }
  function nonce() { const a = new Uint8Array(16); cryptoApi().getRandomValues(a); return hex(a); }
  async function newWorld(name) {
    const kp = await cryptoApi().subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const pub = publicCore(await cryptoApi().subtle.exportKey('jwk', kp.publicKey));
    const priv = await cryptoApi().subtle.exportKey('jwk', kp.privateKey);
    return { schema: 'idgaf/world/v0', name: String(name || 'My world').trim().slice(0, 70), id: await actorId(pub), public_key: pub, private_key: priv, created_at: new Date().toISOString() };
  }
  async function validateWorld(w) {
    if (!w || w.schema !== 'idgaf/world/v0' || w.id !== await actorId(w.public_key)) throw new Error('World identity mismatch');
    const priv = await cryptoApi().subtle.importKey('jwk', w.private_key, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    const challenge = bytes('idgaf/world/challenge/v0');
    const sig = await cryptoApi().subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, priv, challenge);
    const pub = await cryptoApi().subtle.importKey('jwk', publicCore(w.public_key), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    if (!await cryptoApi().subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, sig, challenge)) throw new Error('World private key does not match public key');
    return true;
  }
  function requiredString(v, label, max = 600) {
    if (typeof v !== 'string' || !v.trim() || v.length > max) throw new Error(label + ' is required (max ' + max + ' characters)');
    return v.trim();
  }
  function optionalString(v, label, max = 600) {
    if (v === undefined || v === null || v === '') return '';
    if (typeof v !== 'string' || v.length > max) throw new Error(label + ' must be at most ' + max + ' characters');
    return v.trim();
  }
  function shape(kind, b) {
    if (!b || typeof b !== 'object' || Array.isArray(b)) throw new Error('Invalid record body');
    const ref = (x, name) => requiredString(x, name, 120);
    switch (kind) {
      case 'post':
        if (!['OFFER', 'NEED'].includes(b.mode)) throw new Error('Post mode must be OFFER or NEED');
        requiredString(b.title, 'Title', 120);
        optionalString(b.description, 'Description', 1600);
        optionalString(b.place, 'Area', 100);
        if (!Array.isArray(b.tags) || b.tags.length > 12 || b.tags.some(t => typeof t !== 'string' || !t || t.length > 24)) throw new Error('Invalid tags');
        // Signed, opaque evidence link only: does not carry PENNY raw candidate or grant authority.
        if (b.source !== undefined) {
          const v = b.source;
          if (!v || typeof v !== 'object' || Array.isArray(v) ||
              Object.keys(v).sort().join('|') !== 'attestation|candidate_sha256|requirement_id|schema' ||
              v.schema !== 'idgaf/penny-source/v0' ||
              !/^[a-f0-9]{64}$/.test(v.candidate_sha256 || '') ||
              !/^item-00[1-8]$/.test(v.requirement_id || '') ||
              v.attestation !== 'reviewer-declared-public-safe') throw new Error('Invalid PENNY source metadata');
        }
        break;
      case 'withdraw': ref(b.post_id, 'post_id'); optionalString(b.note, 'Note'); break;
      case 'proposal': ref(b.offer_id, 'offer_id'); ref(b.need_id, 'need_id'); ref(b.to, 'Recipient'); requiredString(b.terms, 'Terms', 2000); break;
      case 'response': ref(b.proposal_id, 'proposal_id'); if (!['ACCEPT', 'HOLD', 'REFUSE'].includes(b.decision)) throw new Error('Unknown response'); optionalString(b.note, 'Note'); break;
      case 'claim': ref(b.proposal_id, 'proposal_id'); ref(b.acceptance_id, 'acceptance_id'); requiredString(b.note, 'Claim', 1200); break;
      case 'confirmation': ref(b.claim_id, 'claim_id'); requiredString(b.note, 'Confirmation', 1200); break;
      default: throw new Error('Unknown record type');
    }
  }
  async function sign(world, kind, body, now) {
    await validateWorld(world);
    if (!KINDS.has(kind)) throw new Error('Unknown record type');
    shape(kind, body);
    const payload = { schema: SCHEMA, kind, author: world.id, created_at: now || new Date().toISOString(), nonce: nonce(), body };
    const toSign = bytes('idgaf/record/v0:' + canonical(payload));
    const key = await cryptoApi().subtle.importKey('jwk', world.private_key, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    return { id: 'rec:' + await sha('idgaf/record/v0:' + canonical(payload)), public_key: world.public_key, payload, signature: b64(await cryptoApi().subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, toSign)) };
  }
  async function verify(r) {
    try {
      if (!r || typeof r !== 'object' || JSON.stringify(r).length > 16000 || typeof r.signature !== 'string') return false;
      const p = r.payload;
      if (!p || p.schema !== SCHEMA || !KINDS.has(p.kind) || typeof p.created_at !== 'string' || !Number.isFinite(Date.parse(p.created_at)) || !/^[0-9a-f]{32}$/.test(p.nonce)) return false;
      if (p.author !== await actorId(r.public_key)) return false;
      shape(p.kind, p.body);
      const signed = 'idgaf/record/v0:' + canonical(p);
      if (r.id !== 'rec:' + await sha(signed)) return false;
      const k = await cryptoApi().subtle.importKey('jwk', publicCore(r.public_key), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      return !!await cryptoApi().subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, unb64(r.signature), bytes(signed));
    } catch { return false; }
  }
  const byId = records => new Map(records.map(r => [r.id, r]));
  function model(records) {
    const rs = Array.from(byId(records).values());
    const map = byId(rs);
    const kind = k => rs.filter(r => r.payload.kind === k);
    const posts = kind('post');
    const withdrawals = kind('withdraw');
    const activePosts = posts.filter(p => !withdrawals.some(w => w.payload.author === p.payload.author && w.payload.body.post_id === p.id));
    const get = (id, k) => { const r = map.get(id); return r && r.payload.kind === k ? r : null; };
    const proposals = kind('proposal').filter(p => {
      const o = get(p.payload.body.offer_id, 'post');
      const n = get(p.payload.body.need_id, 'post');
      return !!(o && n && o.payload.body.mode === 'OFFER' && n.payload.body.mode === 'NEED' && o.payload.author !== n.payload.author &&
        (p.payload.author === o.payload.author || p.payload.author === n.payload.author) &&
        p.payload.body.to === (p.payload.author === o.payload.author ? n.payload.author : o.payload.author));
    });
    const proposalIds = new Set(proposals.map(p => p.id));
    const responses = kind('response').filter(r => {
      const p = get(r.payload.body.proposal_id, 'proposal');
      return p && proposalIds.has(p.id) && r.payload.author === p.payload.body.to;
    });
    function status(p) {
      const answers = responses.filter(r => r.payload.body.proposal_id === p.id);
      if (!answers.length) return { state: 'AWAITING', answer: null };
      const decisions = new Set(answers.map(a => a.payload.body.decision));
      if (decisions.has('ACCEPT') && decisions.has('REFUSE')) return { state: 'CONFLICT', answer: null };
      if (decisions.has('REFUSE')) return { state: 'REFUSED', answer: null };
      if (decisions.has('ACCEPT')) return { state: 'ACCEPTED', answer: answers.find(a => a.payload.body.decision === 'ACCEPT') };
      return { state: 'HELD', answer: null };
    }
    const claims = kind('claim').filter(r => {
      const p = get(r.payload.body.proposal_id, 'proposal');
      if (!p || !proposalIds.has(p.id) || ![p.payload.author, p.payload.body.to].includes(r.payload.author)) return false;
      const s = status(p);
      return s.state === 'ACCEPTED' && responses.some(a => a.id === r.payload.body.acceptance_id && a.payload.body.proposal_id === p.id && a.payload.body.decision === 'ACCEPT');
    });
    const claimIds = new Set(claims.map(r => r.id));
    const confirmations = kind('confirmation').filter(r => {
      const c = get(r.payload.body.claim_id, 'claim');
      if (!c || !claimIds.has(c.id)) return false;
      const p = get(c.payload.body.proposal_id, 'proposal');
      return p && r.payload.author !== c.payload.author && [p.payload.author, p.payload.body.to].includes(r.payload.author);
    });
    return { records: rs, posts, activePosts, proposals, responses, claims, confirmations, status, get };
  }
  function terms(s) { return (s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').split(/[^\p{L}\p{N}]+/u).filter(x => x.length >= 3 && !STOP.has(x)); }
  function score(a, b) {
    const ta = new Set([...(a.payload.body.tags || []).map(s => s.toLowerCase()), ...terms(a.payload.body.title)]);
    const tb = new Set([...(b.payload.body.tags || []).map(s => s.toLowerCase()), ...terms(b.payload.body.title)]);
    const shared = Array.from(ta).filter(t => tb.has(t));
    const tags = shared.filter(x => (a.payload.body.tags || []).map(t => t.toLowerCase()).includes(x) || (b.payload.body.tags || []).map(t => t.toLowerCase()).includes(x));
    return { points: shared.length + tags.length * 3, shared };
  }
  function matches(records, actor) {
    const m = model(records), a = m.activePosts.filter(p => p.payload.body.mode === 'OFFER');
    const b = m.activePosts.filter(p => p.payload.body.mode === 'NEED');
    const out = [];
    for (const o of a) for (const n of b) {
      if (o.payload.author === n.payload.author) continue;
      if (actor && o.payload.author !== actor && n.payload.author !== actor) continue;
      const s = score(o, n);
      if (s.points > 0) out.push({ offer: o, need: n, ...s });
    }
    return out.sort((x, y) => y.points - x.points);
  }
  async function parseBundle(data, current) {
    if (!data || data.schema !== BUNDLE || !Array.isArray(data.records) || data.records.length > 3000) throw new Error('Not an IDGAF public bundle (or too many records)');
    if (JSON.stringify(data).length > 5_000_000) throw new Error('Bundle exceeds 5 MB');
    const existing = byId(current || []), incoming = new Map();
    for (const r of data.records) {
      if (!await verify(r)) throw new Error('Invalid signature or malformed record: ' + String(r && r.id).slice(0, 45));
      if (incoming.has(r.id) && canonical(incoming.get(r.id)) !== canonical(r)) throw new Error('Two variants of the same record in this bundle');
      if (existing.has(r.id) && canonical(existing.get(r.id).payload) !== canonical(r.payload)) throw new Error('Record ID collision');
      incoming.set(r.id, r);
    }
    const fresh = Array.from(incoming.values()).filter(r => !existing.has(r.id));
    return { fresh, combined: Array.from(existing.values()).concat(fresh) };
  }
  function makeBundle(records, world) { return { schema: BUNDLE, exported_at: new Date().toISOString(), exporter: world ? world.id : '', records: records || [] }; }
  return { SCHEMA, BUNDLE, canonical, newWorld, validateWorld, actorId, sign, verify, model, matches, parseBundle, makeBundle };
});
