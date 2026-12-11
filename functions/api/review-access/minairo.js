import { reviewAccess } from '../../../server/review-access.js';

// A production secret may override this verifier. The invitation itself is never committed.
const invitationVerifier = '734ce756f8c413ef3adb130d43119cd64aa5091a80e5e8af2c8229512416598f';

export const onRequest = context => reviewAccess({ ...context, params: { app: 'minairo' } }, Date.now(), invitationVerifier);
