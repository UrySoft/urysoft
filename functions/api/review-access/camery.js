import { reviewAccess } from '../../../server/review-access.js';
import { checkedKey } from '../../../server/camery-live-profile.js';

const invitationVerifier = '3cb26886650ca3cd16a11a29fdf5d7c5fe5a1131c35db2d0e13aee61e2afc24c';

export async function onRequest({ request, env }) {
  const signer = env.STORAGEY_LIVE_LICENSE_PRIVATE_KEY;
  if (!signer || !(await checkedKey(signer))) {
    return Response.json({ error: 'REVIEW_ACCESS_UNAVAILABLE' }, { status: 503 });
  }
  return reviewAccess({
    request,
    params: { app: 'camery' },
    env: {
      CAMERY_LIVE_LICENSE_PRIVATE_KEY: signer,
      CAMERY_LIVE_DB: env.CAMERY_LIVE_DB ?? env.STORAGEY_LIVE_DB,
      CAMERY_PLAY_REVIEW_SHA256: env.CAMERY_PLAY_REVIEW_SHA256
    }
  }, Date.now(), invitationVerifier);
}
