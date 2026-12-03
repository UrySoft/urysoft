import { reviewAccess } from '../../../server/review-access.js';
import { checkedKey } from '../../../server/camery-live-profile.js';

const invitationVerifier = 'e99897e05ee5696dfc6e674ea8798fe57f31102e21bb7a69c82cd6da163f6de8';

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
