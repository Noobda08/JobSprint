const {OAuth2Client} = require('google-auth-library');
const {findUserFromRequest} = require('./_users.js');
const client = new OAuth2Client();

async function getProfileIdentity(req) {
  const idToken = req.headers?.['x-google-id-token'] || req.headers?.['X-Google-ID-Token'];
  if (!idToken) {
    const result = await findUserFromRequest(req);
    if (!result.user) return result;
    return {identity:{google_id:result.user.google_id,email:result.user.email}};
  }
  if (typeof idToken !== 'string' || idToken.length > 16384) return {status:401,error:'invalid_identity'};
  const audience = process.env.GOOGLE_CLIENT_ID;
  if (!audience) return {status:503,error:'identity_provider_unconfigured'};
  try {
    const ticket = await client.verifyIdToken({idToken,audience});
    const payload = ticket.getPayload();
    const now = Math.floor(Date.now()/1000);
    if (!payload || typeof payload.sub !== 'string' || !payload.sub || !payload.email ||
        payload.email_verified !== true || !Number.isFinite(payload.exp) || payload.exp <= now) {
      return {status:401,error:'invalid_identity'};
    }
    return {identity:{google_id:payload.sub,email:payload.email}};
  } catch {
    return {status:401,error:'invalid_identity'};
  }
}
module.exports = {getProfileIdentity};
