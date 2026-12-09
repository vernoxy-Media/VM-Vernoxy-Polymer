import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';

// config.ts reads these when it is first imported
process.env.SUPABASE_URL ||= 'http://localhost';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test-key';
process.env.JWT_SECRET ||= 'test-secret';

type Auth = typeof import('../auth.js');
let auth: Auth;
before(async () => {
  auth = await import('../auth.js');
});

const run = async (mw: ReturnType<Auth['createRequireAuth']>, token: string) => {
  const req: any = { headers: { authorization: `Bearer ${token}` } };
  const out: { status?: number; body?: any; next: boolean } = { next: false };
  const res: any = {
    status(code: number) {
      out.status = code;
      return res;
    },
    json(body: unknown) {
      out.body = body;
      return res;
    }
  };
  await mw(req, res, () => {
    out.next = true;
  });
  return { ...out, user: req.user };
};

let n = 0;
const tokenFor = (role = 'Production Manager') => {
  n += 1; // each test uses its own user id, so the account cache never leaks between tests
  return { id: `u-${n}`, token: auth.signToken({ id: `u-${n}`, name: 'T', email: 't@x', role: role as any }) };
};

describe('requireAuth checks the account in the database', () => {
  it('an active user passes with the role from the database', async () => {
    const { token } = tokenFor('Production Manager');
    const r = await run(auth.createRequireAuth(async () => ({ role: 'Production Manager', status: 'Active' })), token);
    assert.equal(r.next, true);
    assert.equal(r.user.role, 'Production Manager');
  });

  it('a role changed by the Admin applies at once, without signing in again', async () => {
    const { token } = tokenFor('Admin');
    const r = await run(auth.createRequireAuth(async () => ({ role: 'Sales User', status: 'Active' })), token);
    assert.equal(r.next, true);
    assert.equal(r.user.role, 'Sales User');
  });

  it('a deactivated or deleted user is signed out', async () => {
    for (const account of [{ role: 'Sales User' as const, status: 'Inactive' }, null]) {
      const { token } = tokenFor();
      const r = await run(auth.createRequireAuth(async () => account), token);
      assert.equal(r.next, false);
      assert.equal(r.status, 401);
      assert.equal(r.body.error.code, 'UNAUTHENTICATED');
    }
  });

  it('when the database cannot be reached, the token is used as before', async () => {
    const { token } = tokenFor('Dispatch Team');
    const r = await run(
      auth.createRequireAuth(async () => {
        throw new Error('offline');
      }),
      token
    );
    assert.equal(r.next, true);
    assert.equal(r.user.role, 'Dispatch Team');
  });

  it('reads the database at most once per 30 seconds per user, and again after forgetAccount', async () => {
    const { id, token } = tokenFor();
    let reads = 0;
    const mw = auth.createRequireAuth(async () => {
      reads += 1;
      return { role: 'Production Manager', status: 'Active' };
    });
    await run(mw, token);
    await run(mw, token);
    assert.equal(reads, 1);
    auth.forgetAccount(id);
    await run(mw, token);
    assert.equal(reads, 2);
  });

  it('a missing or invalid token is still refused', async () => {
    const mw = auth.createRequireAuth(async () => ({ role: 'Admin', status: 'Active' }));
    assert.equal((await run(mw, '')).status, 401);
    assert.equal((await run(mw, 'not-a-token')).status, 401);
  });
});
