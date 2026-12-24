const PASSWORD = 'Password123';

// Log in through the API and hand the token to the page, so most tests skip the login form.
async function loginAs(page, who) {
  const res = await page.request.post('/api/v1/auth/login', { data: { email: `${who}@snippetvault.test`, password: PASSWORD } });
  const { data } = await res.json();
  await page.addInitScript((t) => localStorage.setItem('sv_token', t), data.token);
  return data.token;
}

async function apiToken(request, who) {
  const res = await request.post('/api/v1/auth/login', { data: { email: `${who}@snippetvault.test`, password: PASSWORD } });
  return (await res.json()).data.token;
}

module.exports = { PASSWORD, loginAs, apiToken };
