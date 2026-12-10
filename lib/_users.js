const { supabaseAdmin } = require('./_supabase.js');

function requestToken(req) {
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  const header = req.headers?.authorization || req.headers?.Authorization || '';
  const bearer = typeof header === 'string' && /^Bearer /i.test(header) ? header.slice(7).trim() : '';
  const candidates = [bearer, req.query?.token, body?.token].filter(v => v !== undefined && v !== null && v !== '');
  if (!candidates.length || candidates.some(v => typeof v !== 'string') || new Set(candidates).size !== 1) return null;
  const token = candidates[0];
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token) ? token : null;
}

async function findUserFromRequest(req) {
  const token = requestToken(req);
  if (!token) return {status:401,error:'authentication_required'};
  const {data,error} = await supabaseAdmin.from('users')
    .select('id,email,name,google_id,token').eq('token',token).maybeSingle();
  if (error) return {status:500,error:'identity_lookup_failed'};
  if (!data) return {status:401,error:'invalid_session'};
  const hint = req.query?.google_id;
  if (hint !== undefined && String(hint) !== String(data.google_id)) return {status:403,error:'identity_mismatch'};
  return {user:data};
}
module.exports = { findUserFromRequest, requestToken };
